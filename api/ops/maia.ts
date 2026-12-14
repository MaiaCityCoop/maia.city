// avenMAIA (I-29): Maia City's own orchestrating agent. Admins talk to her; she reads and
// writes only through the two tools every agent has (search, execute), as the admin who
// asked, marked as agent avenMAIA. What she may run is decided by authorize alone, like any agent's:
// her group, capped by her person's (I-176).
import * as z from 'zod';
import { isRefusal } from '../access';
import type { OpCall } from '../agent-tools';
import { ask, budget, note, spent, type AiGateway, type AiMessage } from '../ai';
import { config } from '../config';
import type { User } from '../identity';
import { buildInstructions } from '../instructions';
import {
	checkImages,
	dataUrls,
	type ImageRef,
	imageNote,
	keepImages,
	MAX_IMAGES
} from './maia-images';
import {
	changeNote,
	changesOf,
	inventedIn,
	NO_REFUSAL_RAN,
	stripToolLines,
	toldInstead,
	trueTitles,
	WITHDRAWN_PAST,
	WITHDRAWN_REFUSAL
} from '../maia-ground';
import { PROMPTS } from '../prompts';
import { maiaToolsFor, numbersOf, ops, runCalls, type Step, titleOf } from './maia-tools';
import { defineOp, OpError, type OpContext } from './registry';
import { offsetOf, paged, PAGING } from './page';

export { maiaToolsFor } from './maia-tools';

/** Her turn's budget ran out (I-182): what ran is listed, and she can go on when asked. */
/** I-244: a tool call's arguments, checked before they run; a call keeps keys it should not have,
 * so the op door can say where they belong (G-277). */
const toolArgs = z.object({
	query: z.string().optional(),
	calls: z
		.array(
			z.looseObject({
				op: z.string(),
				input: z.record(z.string(), z.unknown()).optional(),
				each: z.array(z.record(z.string(), z.unknown())).optional(),
				fields: z.array(z.string()).optional()
			})
		)
		.optional()
});

export const STOPPED = 'I stopped at the limit of one turn; ask me to continue.';
/** I-221: when the budget ends her turn right after a failed call, she says that call's error. */
const stoppedReply = (steps: Step[]) => {
	const error = steps.at(-1)?.error;
	return error ? `${STOPPED}\n\nMy last call failed: ${error}.` : STOPPED;
};
const BUSY_AFTER_STEPS =
	'The model became busy before I could finish; what ran is listed here. Ask me to continue.';
const isCode = (e: unknown, code: string) => e instanceof OpError && e.code === code;
/** Her context window (I-35): the newest turns that fit, oldest dropped first. */
export const MAX_CONTEXT_TOKENS = 100_000;

/** What she says after a refusal: she stops and names the op and its code (I-42). */
export const refusedReply = (what: string) =>
	`I can't run ${what}: access refused, so I stopped. It is outside what I may do for you.`;

/** I-122: what avenMAIA says whenever a capture of hers ran. */
export const SAVED_NOTE = 'Saved to the shared brain: every agent can read it.';
/** Her wake from the brain, at most this long in her system prompt. */
const WAKE_MAX = 6000;

/**
 * Runs one tool call; a malformed call is reported back to the model, not thrown. A call authorize
 * refuses comes back with refused set, which ends her turn (I-42).
 */
async function runTool(
	ctx: OpContext,
	user: User,
	name: string,
	args: string
): Promise<{
	ok: boolean;
	refused?: string;
	error?: string;
	changed: string[];
	result: unknown;
}> {
	const input = (() => {
		try {
			const parsed = toolArgs.safeParse(JSON.parse(args || '{}'));
			return parsed.success ? parsed.data : null;
		} catch {
			return null; // not JSON: answered below as arguments that are not JSON
		}
	})();
	if (!input)
		return {
			ok: false,
			error: `${name} (arguments are not JSON in the tool's shape)`,
			changed: [],
			result: { error: "arguments are not JSON in the tool's shape" }
		};
	const { executeOps, searchOps, isMutation } = await ops();
	if (name === 'search') return { ok: true, changed: [], result: searchOps(user, input.query) };
	if (name === 'execute' && input.calls) {
		const calls: OpCall[] = input.calls.slice(0, 20);
		const r = await executeOps(user, calls, ctx);
		const changed = changesOf(calls, r.results, isMutation);
		const no = r.results.find((x) => !x.ok && isRefusal(x.error));
		const refused = no && !no.ok ? `${no.op} (${no.error})` : undefined;
		const failed = r.results.find((x) => !x.ok);
		const error = failed && !failed.ok ? `${failed.op} (${failed.error})` : undefined;
		return { ok: !('stoppedAt' in r), refused, error, changed, result: r };
	}
	const error = `unknown tool ${name}`;
	return { ok: false, error, changed: [], result: { error } };
}

type Turn = { role: 'user' | 'assistant'; content: string; steps?: Step[]; images?: ImageRef[] };

/** A deliberately rough token estimate (about 4 characters a token), with no tokenizer. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4) + 4;

/**
 * The newest turns whose estimate, with the system prompt, stays within the budget. Stops at the
 * first turn that does not fit, so the window is always a contiguous recent stretch; the newest
 * turn (the admin's new message) is always kept.
 */
export function fitWindow<T extends { content: string }>(
	system: string,
	turns: T[],
	budget = MAX_CONTEXT_TOKENS
) {
	let left = budget - estimateTokens(system);
	const kept: T[] = [];
	for (let i = turns.length - 1; i >= 0; i--) {
		left -= estimateTokens(turns[i].content);
		if (left < 0 && kept.length) break;
		kept.unshift(turns[i]);
	}
	return kept;
}

/**
 * What the model sees of a past turn (I-55): her words as she said them, without any tool
 * record she wrote. A summary inside her own text taught her to write it instead of calling
 * tools; what the ops changed reaches her in the system prompt instead (ledger).
 */
const asContext = (t: Turn): AiMessage => ({
	role: t.role,
	content: t.role === 'assistant' ? pastAnswer(t) : t.content + imageNote(t.images?.length ?? 0)
});

/**
 * Her past answer as she sees it: one that claimed a change no step made (I-85), or a refusal no
 * call got (I-450), is replaced by a withdrawal, so she stops imitating it. Steps from before I-55 carry no record of what
 * changed; those answers are left as they are.
 */
const pastAnswer = (t: Turn) => {
	const steps = t.steps ?? [];
	const known = steps.every((s) => Array.isArray(s.changed));
	const invented = known && inventedIn(t.content, steps);
	if (invented === 'refusal') return WITHDRAWN_REFUSAL;
	if (invented && !changedIn(steps).length) return WITHDRAWN_PAST;
	return stripToolLines(t.content);
};

/** What each earlier answer in her window changed, from the ops that ran, for her system prompt. */
const ledger = (turns: Turn[]) => {
	const notes = turns
		.filter((t) => t.role === 'assistant')
		.map((t, n) => `${n + 1}. ${changeNote(changedIn(t.steps))}`);
	if (!notes.length) return '';
	return `\n\nWhat your earlier answers below changed, from the ops that ran, oldest first (your words are not a record of it):\n${notes.join('\n')}`;
};

/** Everything a turn's steps changed. */
const changedIn = (steps: Step[] = []) => steps.flatMap((s) => s.changed ?? []);

/** A person's history, oldest first; a page (I-198) counts back from the newest message. */
const history = async (ctx: OpContext, limit: number | null = null, offset = 0) =>
	(
		await ctx.db.query<Turn & { at: string }>(
			`SELECT role, content, steps, images, at FROM maia_message WHERE user_id = $1
			 ORDER BY seq DESC LIMIT $2 OFFSET $3`,
			[ctx.user.id, limit, offset]
		)
	).reverse();

const remember = async (ctx: OpContext, t: Turn) => {
	const id = crypto.randomUUID();
	await ctx.db.query(
		`INSERT INTO maia_message (id, user_id, role, content, steps, images)
		 VALUES ($1, $2, $3, $4, $5, $6)`,
		[
			id,
			ctx.user.id,
			t.role,
			t.content,
			JSON.stringify(t.steps ?? []),
			JSON.stringify(t.images ?? [])
		]
	);
	return id;
};

/** The admin as avenMAIA acts for them: marked as the agent avenMAIA, one session per turn. */
const asMaia = (user: User): User => ({
	...user,
	agent: true,
	client: 'avenMAIA',
	session: `avenmaia-${crypto.randomUUID()}`
});

type WakeItem = { text: string; signed_by?: string | null };
type WakeResult = Record<string, WakeItem | WakeItem[] | string | null | undefined>;

/**
 * I-122: what the shared brain holds for Maia City, for her system prompt. It is read as an agent
 * reads it (fenced: no stored text can open or close a tag) and marked as data; nothing when the
 * brain holds nothing or cannot be read.
 */
export async function brainWake(ctx: OpContext): Promise<string> {
	const { executeOps } = await ops();
	const r = await executeOps(
		asMaia(ctx.user),
		[{ op: 'brain.wake', input: { project: 'maia.city' } }],
		ctx
	);
	const first = r.results[0];
	if (!first?.ok) return '';
	const w = first.result as WakeResult;
	const items = (key: string) =>
		[w[key]].flat().filter((i): i is WakeItem => !!i && typeof i === 'object');
	const lines = [
		...items('handoff').map((i) => `- where things were left: ${i.text}`),
		...items('handoffs').map((i) => `- another session left: ${i.text}`),
		...items('beliefs').map((i) => `- a belief: ${i.text}`),
		...items('changing').map((i) => `- learned: ${i.text}`),
		...items('standing')
			.filter((i) => i.signed_by)
			.map((i) => `- a rule a person signed: ${i.text}`),
		...items('journal').map((i) => `- journal: ${i.text}`)
	].map((l) => l.replace(/\s*\n\s*/g, ' '));
	if (!lines.length) return '';
	let body = lines.join('\n');
	if (body.length > WAKE_MAX) body = `${body.slice(0, WAKE_MAX)} [...]`;
	return `## What the shared brain holds\n<maia-brain>\n${String(w.data_notice ?? '')}\n${body}\n</maia-brain>`;
}

/** One turn of the tool loop: tools run only on verified answers (I-29), events stream (I-33). */
async function converse(ctx: OpContext, gateway: AiGateway, context: string, convo: AiMessage[]) {
	// The newest message is the one the person just wrote.
	const as = { ...asMaia(ctx.user), words: String(convo.at(-1)?.content ?? '') };
	const run = runTool.bind(null, ctx);
	const steps: Step[] = [];
	const receipts: string[] = [];
	const emit = ctx.emit ?? (() => {});
	/** What changed comes from the ops that ran, never from her text (I-55). */
	const record = () => {
		const changes = changedIn(steps);
		return { changes, note: changeNote(changes), steps, receipts };
	};
	/** Her reply, without any tool record she wrote herself, naming intents by their real titles. */
	const done = async (text: string) => {
		const reply = await trueTitles(stripToolLines(text), (seq) => titleOf(as, seq, ctx));
		// I-122: a save of hers is always told, with who can read it; never without one.
		const saved = changedIn(steps).some((c) => c.startsWith('brain.capture'));
		return { reply: saved ? `${reply}\n\n${SAVED_NOTE}` : reply, ...record() };
	};
	/** Set after one invented report: the next answer must call a tool (I-85, I-450). */
	let pressed: 'action' | 'refusal' | null = null;
	let toolChoice: 'required' | undefined;
	// I-182 (rules 54, 55): the turn's steps and tokens are bounded, whatever the model asks.
	const limit = budget(config.ai.budgets.maiaTurn);
	for (let round = 0; !spent(limit); round++) {
		// Deltas are shown as unverified (I-33); nothing acts on them until verified.
		let streamed = false;
		const answer = await ask({
			db: ctx.db,
			gateway,
			prompt: PROMPTS.maiaRole,
			context: pressed === 'refusal' ? context + NO_REFUSAL_RAN : context,
			messages: convo,
			tools: maiaToolsFor(as),
			budget: limit,
			toolChoice,
			onDelta: (text) => ((streamed = true), emit('text-delta', { round, text }))
		})
			// I-121: busy after she already ran calls: the turn keeps its record.
			.catch((e) => {
				if (isCode(e, 'ai_budget')) return 'budget' as const;
				return steps.length && isCode(e, 'ai_busy') ? null : Promise.reject(e);
			});
		if (answer === 'budget') break;
		if (!answer) return done(BUSY_AFTER_STEPS);
		if (!answer.verified) {
			emit('withdrawn', { round });
			throw new OpError(400, 'unverified_answer');
		}
		emit('verified', { round });
		if (!streamed && answer.message.content)
			emit('text-delta', { round, text: answer.message.content });
		if (answer.receiptId) receipts.push(answer.receiptId);
		toolChoice = undefined;
		const calls = answer.message.tool_calls ?? [];
		if (!calls.length) {
			const text = answer.message.content ?? '';
			// I-85, I-450: an invented report is never shown. She is asked once more, a tool required,
			// unless something changed (nothing is done twice); then the admin is told what ran.
			const changes = changedIn(steps);
			const invented = inventedIn(text, steps, await numbersOf(as, text, changes, ctx));
			if (!invented) return done(text);
			emit('withdrawn', { round });
			if (pressed || changes.length) {
				emit('text-delta', { round, text: toldInstead(invented, changes) });
				return done(toldInstead(invented, changes));
			}
			pressed = invented;
			toolChoice = 'required';
			convo.push(answer.message, note(PROMPTS.maiaNudge));
			continue;
		}
		convo.push(answer.message);
		const refused = await runCalls({ as, run, calls, round, steps, convo, emit });
		if (refused === null) continue;
		// A refusal ends the turn: asking the model again only retried it (I-42).
		emit('text-delta', { round, text: refusedReply(refused) });
		return { reply: refusedReply(refused), ...record() };
	}
	return done(stoppedReply(steps));
}

const text = z.string().trim().min(1).max(20_000);

export const maiaOps = [
	defineOp({
		name: 'maia.chat',
		kind: 'mutation',
		description:
			"Talk to avenMAIA: send the new message, with up to 4 images stored by blob.put (png, jpeg, webp, gif; each kept as an image artifact and read by the model in this turn); your conversation with her is kept on live and she sees its newest turns within 100k tokens. She answers and acts through search and execute as you, marked as agent avenMAIA; every answer's receipt from the attested model is verified before any tool runs.",
		input: z
			.object({
				message: text.optional(),
				/** Older clients and agents: the last message is the new one; the rest is ignored. */
				messages: z
					.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(20_000) }))
					.min(1)
					.max(40)
					.optional(),
				/** I-232: images stored with blob.put (png, jpeg, webp, gif), by hash. */
				images: z
					.array(z.string().regex(/^[0-9a-f]{64}$/))
					.max(MAX_IMAGES)
					.optional()
			})
			.refine((i) => i.message ?? i.messages, { message: 'message is required' }),
		run: async (ctx, i) => {
			const gateway = ctx.ports.ai;
			if (!gateway) throw new OpError(400, 'ai_unavailable');
			const message = i.message ?? i.messages!.at(-1)!.content;
			// I-232: every image is checked before anything is kept, then kept as an artifact.
			const images = await keepImages(ctx, await checkImages(ctx, i.images ?? []));
			const asked = await remember(ctx, { role: 'user', content: message, images });
			const wake = await brainWake(ctx);
			const context = `${await buildInstructions(ctx, ctx.user)}${wake ? `\n\n${wake}` : ''}`;
			const turns = fitWindow(`${PROMPTS.maiaRole.text}\n\n${context}`, await history(ctx));
			const convo = turns.map(asContext);
			// The model reads the images in the turn they were sent in; later turns get a note.
			if (images.length)
				convo[convo.length - 1] = {
					role: 'user',
					content: message,
					images: await dataUrls(ctx, images)
				};
			const result = await converse(ctx, gateway, context + ledger(turns), convo).catch(
				async (e) => {
					// I-121: nothing ran and the chat gives the message back, so it is not kept twice.
					if (isCode(e, 'ai_busy'))
						await ctx.db.query('DELETE FROM maia_message WHERE id = $1', [asked]);
					throw e;
				}
			);
			await remember(ctx, { role: 'assistant', content: result.reply, steps: result.steps });
			return result;
		}
	}),
	defineOp({
		name: 'maia.history',
		kind: 'query',
		description:
			'Your conversation with avenMAIA, oldest first: each message with her tool steps in summary.' +
			PAGING(200),
		input: z.object(paged(200, 1000)),
		run: async (ctx, i) => ({ messages: await history(ctx, i.limit, offsetOf(i.cursor)) })
	})
];
