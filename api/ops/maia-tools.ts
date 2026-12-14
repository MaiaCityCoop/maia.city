// avenMAIA's two tools at run time (I-29, I-171): how the model sees them, how a call runs as her,
// and how one answer's calls run in order. Split from ./maia.ts so each file stays readable (I-183).
import type { AiMessage, ToolCall, ToolDef } from '../ai';
import type { Runtime } from '../adapters';
import type { User } from '../identity';
import type { Emit } from './registry';
import { EXECUTE_DESCRIPTION, SEARCH_DESCRIPTION } from '../tool-descriptions';

/**
 * Her tools run ops through the op registry (./index), and the registry lists this op: both load
 * when she runs, never at import, so the two form no import cycle (I-183).
 */
export const ops = async () => {
	const [{ executeOps, searchOps }, { isMutation }] = await Promise.all([
		import('../agent-tools'),
		import('./index')
	]);
	return { executeOps, searchOps, isMutation };
};

/** changed: the mutations that succeeded, from the op results (I-55); absent on older steps. */
/** error: the failed op and its code (I-221), for the reply when the budget ends the turn. */
export type Step = { tool: string; input: string; ok: boolean; changed?: string[]; error?: string };

/** Her two tools, as the model sees them: the same execute as every agent's (I-171). */
export function maiaToolsFor(user: User): ToolDef[] {
	return [
		{
			type: 'function',
			function: {
				name: 'search',
				description: SEARCH_DESCRIPTION(user),
				parameters: { type: 'object', properties: { query: { type: 'string' } } }
			}
		},
		{
			type: 'function',
			function: {
				name: 'execute',
				description: EXECUTE_DESCRIPTION,
				parameters: {
					type: 'object',
					required: ['calls'],
					properties: {
						calls: {
							type: 'array',
							maxItems: 20,
							items: {
								type: 'object',
								required: ['op'],
								// I-221: the op's own inputs belong inside input, never beside it.
								additionalProperties: false,
								properties: {
									op: { type: 'string' },
									input: { type: 'object' },
									each: { type: 'array', items: { type: 'object' } },
									fields: { type: 'array', items: { type: 'string' } }
								}
							}
						}
					}
				}
			}
		}
	];
}

/** An intent's title by its number, read as she reads it; undefined when it cannot be read. */
export async function titleOf(user: User, seq: string, runtime: Runtime) {
	const { runCall } = await import('../agent-tools');
	const intent = (await runCall(
		user,
		{ op: 'intent.get', input: { intent: `I-${seq}` } },
		runtime
		// A failed optional label lookup leaves the intent number visible.
	).catch(() => null)) as { title?: string } | null;
	return intent?.title;
}

/**
 * I-450: the I-number of each intent a turn's changes name by its id, read as she reads it, so an
 * answer that names an intent can be held against the call. Nothing is read for an answer naming none.
 */
export async function numbersOf(user: User, text: string, changes: string[], runtime: Runtime) {
	if (!/\bI-\d/i.test(text)) return {};
	const { runCall } = await import('../agent-tools');
	const ids = new Set(changes.map((c) => c.split(' ')[1]).filter((id) => id?.length === 36));
	const numbers: Record<string, string> = {};
	for (const id of ids) {
		const call = { op: 'intent.get', input: { intent: id } };
		// An id that is no intent's, or cannot be read, stays unknown: the answer is not judged by it.
		const intent = (await runCall(user, call, runtime).catch(() => null)) as {
			name?: string;
		} | null;
		if (intent?.name) numbers[id] = intent.name;
	}
	return numbers;
}

/** The most of one tool result the model is handed back. */
export const TOOL_RESULT_MAX = 50_000;

/**
 * A tool result as the model reads it. I-233: one too long is cut and says so, with how to ask for
 * less, never cut silently into JSON that ends mid-way.
 */
export function toolText(result: unknown) {
	const text = JSON.stringify(result) ?? 'null';
	if (text.length <= TOOL_RESULT_MAX) return text;
	return `${text.slice(0, TOOL_RESULT_MAX)}\n[cut: ${TOOL_RESULT_MAX} of ${text.length} characters shown; ask for fewer fields or a smaller limit]`;
}

/** Runs one answer's tool calls in order, each recorded and streamed; the first refusal stops them. */
export async function runCalls(o: {
	as: User;
	/** Runs one call as her; a refusal comes back in refused (I-42). */
	run: (
		user: User,
		name: string,
		args: string
	) => Promise<{
		ok: boolean;
		refused?: string;
		error?: string;
		changed: string[];
		result: unknown;
	}>;
	calls: ToolCall[];
	round: number;
	steps: Step[];
	convo: AiMessage[];
	emit: Emit;
}): Promise<string | null> {
	for (const c of o.calls) {
		const input = c.function.arguments.slice(0, 2000);
		o.emit('step-started', { round: o.round, tool: c.function.name, input });
		const r = await o.run(o.as, c.function.name, c.function.arguments);
		o.steps.push({ tool: c.function.name, input, ok: r.ok, changed: r.changed, error: r.error });
		o.emit('step-done', { round: o.round, tool: c.function.name, ok: r.ok });
		o.convo.push({ role: 'tool', tool_call_id: c.id, content: toolText(r.result) });
		if (r.refused) return r.refused;
	}
	return null;
}
