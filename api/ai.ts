// avenMAIA's model, behind one seam. On live it is RedPill's attested gateway: the
// connection verifies the TEE attestation and pins its TLS key, and every answer's signed
// receipt is verified before anything acts on it. Tests install a scripted gateway instead.
// This is the only file that talks to a model (chat, embeddings,
// transcription), and ask() the only way to chat: a versioned prompt, a step and token budget, a
// schema for a structured answer, and one ai_call row per call with its tokens, cost and latency.
import type { Database } from './adapters';
import type OpenAI from 'openai';
import type * as z from 'zod';
import { firstFree } from './busy';
import { config } from './config';
import { log } from './log';
import { OpError } from './ops/registry';
import { type Prompt, promptTag } from './prompts';
import { credential, egress } from './services';

export type ToolCall = {
	id: string;
	type: 'function';
	function: { name: string; arguments: string };
};
export type AiMessage = {
	role: 'system' | 'user' | 'assistant' | 'tool';
	content: string | null;
	tool_calls?: ToolCall[];
	tool_call_id?: string;
	/** Images a user message carries, as data: URLs; only toOpenAi turns them into parts. */
	images?: string[];
};
export type ToolDef = {
	type: 'function';
	function: { name: string; description: string; parameters: Record<string, unknown> };
};
/** Tokens a call read and wrote, as the provider counted them. */
export type Usage = { input: number; output: number };
export type AiAnswer = {
	message: AiMessage;
	verified: boolean;
	receiptId?: string;
	/** The model that answered and what it counted; absent from scripted gateways. */
	model?: string;
	usage?: Usage;
};
export type OnCall = (written: ToolCall['function']) => void;
/**
 * onDelta, when given, receives the answer's text as the model writes it. It is not
 * verified yet: the answer, and with it every tool call, counts only once `verified` is true.
 */
export type AiGateway = {
	chat(o: {
		messages: AiMessage[];
		tools: ToolDef[];
		onDelta?: (text: string) => void;
		/** Told of a tool call while it is being written: as far as it is, to show and not to run. */
		onCall?: OnCall;
		/** 'required': the answer must call a tool (after a claim with no call). */
		toolChoice?: 'required';
	}): Promise<AiAnswer>;
};

export function getAiGateway(): AiGateway | null {
	if (!credential('redpill')) return null;
	return redpill();
}

type Attested = {
	aci: import('@phala/aci-verifier/runtime').AciConnection;
	client: import('openai').OpenAI;
};

/**
 * One attested, TLS-pinned connection to RedPill, opened on first use and refreshed when its
 * identity expires. Every POST through it must carry a receipt citing verified serving.
 */
export function attested(apiKey: string): () => Promise<Attested> {
	let conn: Promise<Attested> | null = null;
	const connect = async (): Promise<Attested> => {
		const [{ connectAci }, { default: OpenAI }] = await Promise.all([
			import('@phala/aci-verifier/runtime'),
			import('openai')
		]);
		const aci = await connectAci({
			baseURL: config.ai.baseUrl,
			serving: { requireVerified: true, requireReceipt: true }
		});
		if (!aci.identity.transcript.verdict.verified) {
			await aci.close();
			throw new Error(`attestation not verified: ${aci.identity.transcript.verdict.line}`);
		}
		return { aci, client: new OpenAI({ baseURL: aci.baseURL, apiKey, fetch: aci.fetch }) };
	};
	return async () => {
		if (!conn) conn = connect().catch((e) => ((conn = null), Promise.reject(e)));
		const c = await conn;
		if (Date.now() >= c.aci.identity.expiresAt) await c.aci.refresh();
		return c;
	};
}

/** Our message as the OpenAI-compatible API takes it: each role with exactly its own fields. */
export function toOpenAi(m: AiMessage): OpenAI.Chat.Completions.ChatCompletionMessageParam {
	switch (m.role) {
		case 'assistant':
			return { role: 'assistant', content: m.content, tool_calls: m.tool_calls };
		case 'tool':
			return { role: 'tool', content: m.content ?? '', tool_call_id: m.tool_call_id ?? '' };
		default: {
			const text = m.content ?? '';
			if (m.role === 'system' || !m.images?.length) return { role: m.role, content: text };
			const parts = m.images.map((url) => ({ type: 'image_url' as const, image_url: { url } }));
			return { role: 'user', content: [{ type: 'text', text }, ...parts] };
		}
	}
}

/** RedPill through @phala/aci-verifier: attested, TLS-pinned, receipts verified per answer. */
function redpill(): AiGateway {
	const connection = attested(credential('redpill'));
	return {
		async chat({ messages, tools, onDelta, onCall, toolChoice }) {
			const { aci, client } = await connection();
			// Streamed: the verifier hashes the raw SSE bytes as they pass, so the receipt
			// checked after the last chunk covers exactly what was streamed.
			// A busy model is waited out, then the second private model answers. Only the
			// request is retried, before any text; the SDK's own retries are off.
			const { stream, model } = await firstFree(
				[config.ai.model, config.ai.fallbackModel],
				(model) =>
					client.chat.completions
						.create(
							{
								model,
								messages: messages.map(toOpenAi),
								// A call without tools (the ingest write step) sends none, not an empty list.
								...(tools.length ? { tools } : {}),
								...(toolChoice ? { tool_choice: toolChoice } : {}),
								stream: true,
								// The last chunk carries the call's token counts.
								stream_options: { include_usage: true }
							},
							{ maxRetries: 0 }
						)
						.then((stream) => ({ stream, model }))
			);
			let usage: Usage | undefined;
			const message = await collect(stream, onDelta, (u) => (usage = u), onCall);
			const audit = await aci.verifyReceipt();
			return {
				message,
				verified: audit.transcript.verdict.verified,
				receiptId: audit.receiptId,
				model,
				usage
			};
		}
	};
}

type Chunk = {
	usage?: { prompt_tokens: number; completion_tokens: number } | null;
	choices: {
		delta?: {
			content?: string | null;
			tool_calls?: {
				index: number;
				id?: string;
				function?: { name?: string; arguments?: string };
			}[];
		};
	}[];
};

/** Joins a streamed completion into one message; text deltas are passed on as they come. */
export async function collect(
	stream: AsyncIterable<Chunk>,
	onDelta?: (text: string) => void,
	onUsage?: (u: Usage) => void,
	onCall?: OnCall
): Promise<AiMessage> {
	let content = '';
	const calls: ToolCall[] = [];
	for await (const chunk of stream) {
		if (chunk.usage)
			onUsage?.({ input: chunk.usage.prompt_tokens, output: chunk.usage.completion_tokens });
		const delta = chunk.choices[0]?.delta;
		if (delta?.content) {
			content += delta.content;
			onDelta?.(delta.content);
		}
		for (const t of delta?.tool_calls ?? []) {
			const c = (calls[t.index] ??= {
				id: '',
				type: 'function',
				function: { name: '', arguments: '' }
			});
			c.id ||= t.id ?? '';
			c.function.name += t.function?.name ?? '';
			c.function.arguments += t.function?.arguments ?? '';
			onCall?.(c.function);
		}
	}
	return {
		role: 'assistant',
		content: content || null,
		tool_calls: calls.filter(Boolean)
	};
}

/** A loop's limits (rules 54, 55): at most `steps` model calls and `tokens` read and written. */
export type Budget = { steps: number; tokens: number; spent: { steps: number; tokens: number } };
export const budget = (limit: { steps: number; tokens: number }): Budget => ({
	...limit,
	spent: { steps: 0, tokens: 0 }
});
/** True once a loop may not ask again: its steps are used up or its tokens are. */
export const spent = (b: Budget) => b.spent.steps >= b.steps || b.spent.tokens >= b.tokens;

/** What one image is estimated to cost, whatever its size as base64. */
export const IMAGE_TOKENS = 1500;
/**
 * About four characters a token (as the context window does) where the provider did not count; an
 * image counts IMAGE_TOKENS, not the length of its data: URL.
 */
const estimate = (value: unknown) => {
	let images = 0;
	const text = JSON.stringify(value, (key, v: unknown) =>
		key === 'images' && Array.isArray(v) ? ((images += v.length), undefined) : v
	);
	return Math.ceil(text.length / 4) + images * IMAGE_TOKENS;
};

/** One model call as ai_call keeps it (rule 59). */
export type AiCall = {
	prompt: string;
	model: string | null;
	inputTokens: number;
	outputTokens: number;
	costUsd: number | null;
	ms: number;
	ok: boolean;
	verified: boolean;
	error: string | null;
};

/** What a call cost in USD, from config.ai.prices; null for a model without a price. */
export function costOf(model: string | null, u: Usage): number | null {
	const price = model ? config.ai.prices[model] : undefined;
	return price ? (u.input * price.input + u.output * price.output) / 1e6 : null;
}

async function record(call: AiCall, db: Database) {
	try {
		const { recordAiCall } = await import('./ops/ai-calls');
		await recordAiCall(call, db);
	} catch (error) {
		// The record must never cost the answer: a call that could not be kept is logged instead.
		log('warn', 'ai_call.unrecorded', { prompt: call.prompt, error });
	}
}

/** The JSON object in an answer, checked by the schema; null when there is none or it does not fit. */
export function parseWith<T>(schema: z.ZodType<T>, content: string | null): T | null {
	const json = content?.slice(content.indexOf('{'), content.lastIndexOf('}') + 1);
	let value: unknown;
	try {
		value = JSON.parse(json ?? '');
	} catch {
		return null; // not JSON at all: the caller falls back as for any unusable answer
	}
	const got = schema.safeParse(value);
	return got.success ? got.data : null;
}

/** A note to the model in the middle of a turn, from a versioned prompt (rule 57). */
export const note = (p: Prompt): AiMessage => ({ role: 'system', content: p.text });

/**
 * The one way to chat with a model. The prompt (with any context after it) leads the messages;
 * the budget is checked before the call, with this request's own size, and charged after it;
 * every call, answered or not, is kept in ai_call. With a schema the answer's JSON object is
 * parsed into `data` (null when it is not verified or does not fit).
 */
export async function ask<T = undefined>(o: {
	db: Database;
	gateway: AiGateway;
	prompt: Prompt;
	context?: string;
	messages: AiMessage[];
	tools?: ToolDef[];
	budget: Budget;
	schema?: z.ZodType<T>;
	onDelta?: (text: string) => void;
	onCall?: OnCall;
	toolChoice?: 'required';
}): Promise<AiAnswer & { data: T | null }> {
	const system = o.context ? `${o.prompt.text}\n\n${o.context}` : o.prompt.text;
	const messages: AiMessage[] = [{ role: 'system', content: system }, ...o.messages];
	const tools = o.tools ?? [];
	const input = estimate(messages) + (tools.length ? estimate(tools) : 0);
	if (spent(o.budget) || o.budget.spent.tokens + input > o.budget.tokens)
		throw new OpError(400, 'ai_budget');
	const started = performance.now();
	const answer = await o.gateway
		.chat({ messages, tools, onDelta: o.onDelta, onCall: o.onCall, toolChoice: o.toolChoice })
		.catch((error: unknown) => ({ error }));
	const ms = Math.round(performance.now() - started);
	const failed = 'error' in answer;
	const usage = (!failed && answer.usage) || {
		input,
		output: failed ? 0 : estimate(answer.message)
	};
	o.budget.spent.steps++;
	o.budget.spent.tokens += usage.input + usage.output;
	const model = (!failed && answer.model) || null;
	await record(
		{
			prompt: promptTag(o.prompt),
			model,
			inputTokens: usage.input,
			outputTokens: usage.output,
			costUsd: costOf(model, usage),
			ms,
			ok: !failed,
			verified: !failed && answer.verified,
			error: failed ? String((answer.error as Error)?.message ?? answer.error).slice(0, 500) : null
		},
		o.db
	);
	if (failed) throw answer.error;
	const data = o.schema && answer.verified ? parseWith(o.schema, answer.message.content) : null;
	return { ...answer, data };
}
