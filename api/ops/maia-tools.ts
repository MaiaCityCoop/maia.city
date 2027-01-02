// avenMAIA's two tools at run time: how the model sees them, how a call runs as her,
// and how one answer's calls run in order. Split from ./maia.ts so each file stays readable.
import type { AiMessage, ToolCall, ToolDef } from '../ai';
import type { User } from '../identity';
import type { Screen } from '../shared';
import type { Emit } from './registry';
import { EXECUTE_DESCRIPTION, SEARCH_DESCRIPTION } from '../tool-descriptions';

/**
 * Her tools run ops through the op registry (./index), and the registry lists this op: both load
 * when she runs, never at import, so the two form no import cycle.
 */
export const ops = async () => {
	const [{ runAll, searchOps }, { isMutation, isScreen, changesThings }] = await Promise.all([
		import('../agent-tools'),
		import('./index')
	]);
	return { runAll, searchOps, isMutation, isScreen, changesThings };
};

/** changed: the mutations that succeeded, from the op results; absent on older steps. */
/** error: the failed op and its code, for the reply when the budget ends the turn. */
/** screens: what the step showed in the chat (face.show). */
export type Step = {
	tool: string;
	input: string;
	ok: boolean;
	changed?: string[];
	error?: string;
	/** What she made did not pass its check (ok false in the answer): she will correct it. */
	again?: boolean;
	screens?: Screen[];
};
/** What one call of hers came to; refused: authorize said no, which ends her turn. */
export type Ran = {
	ok: boolean;
	refused?: string;
	error?: string;
	again?: boolean;
	changed: string[];
	screens?: Screen[];
	result: unknown;
};

/** Her two tools, as the model sees them: the same execute as every agent's. */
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
								// The op's own inputs belong inside input, never beside it.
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

/** The most of one tool result the model is handed back. */
export const TOOL_RESULT_MAX = 50_000;

/**
 * A tool result as the model reads it. One too long is cut and says so, with how to ask for
 * less, never cut silently into JSON that ends mid-way.
 */
export function toolText(result: unknown) {
	const text = JSON.stringify(result) ?? 'null';
	if (text.length <= TOOL_RESULT_MAX) return text;
	return `${text.slice(0, TOOL_RESULT_MAX)}\n[cut: ${TOOL_RESULT_MAX} of ${text.length} characters shown; ask for fewer fields or a smaller limit]`;
}

/** She often calls an op by its own name, as if it were a tool of hers: then it runs as execute
 * would run it, through the same checks. */
function asTool({ name, arguments: args }: ToolCall['function']) {
	if (!/^[a-z]+(\.[a-z_]+)+$/.test(name)) return { name, args };
	try {
		const input: unknown = JSON.parse(args || '{}');
		return { name: 'execute', args: JSON.stringify({ calls: [{ op: name, input }] }) };
	} catch {
		return { name: 'execute', args }; // not JSON: answered as such
	}
}

/** Lines of a program after which the chat is told how far she is. */
const TOLD_EVERY = 5;
/** Tells the chat which op she is writing a call for, and how many lines of a program it has. */
export function telling(emit: Emit, round: number) {
	let [said, seen] = ['', 0];
	return ({ name, arguments: args }: ToolCall['function']) => {
		if (said && args.length - seen < 100) return;
		seen = args.length;
		const op = [...args.matchAll(/"op"\s*:\s*"([\w.]+)"/g)].at(-1)?.[1];
		const what = op ?? (name === 'execute' ? '' : name);
		const written = args.split('\\n').length - 1;
		const lines = written - (written % TOLD_EVERY);
		if (!what || said === `${what} ${lines}`) return;
		said = `${what} ${lines}`;
		emit('step-coming', { round, op: what, lines });
	};
}

/** Runs one answer's tool calls in order, each recorded and streamed; the first refusal stops them. */
export async function runCalls(o: {
	as: User;
	/** Runs one call as her; a refusal comes back in refused. */
	run: (user: User, name: string, args: string) => Promise<Ran>;
	calls: ToolCall[];
	round: number;
	steps: Step[];
	convo: AiMessage[];
	emit: Emit;
}): Promise<string | null> {
	for (const c of o.calls) {
		const { name: tool, args } = asTool(c.function);
		const input = args.slice(0, 2000);
		o.emit('step-started', { round: o.round, tool, input });
		const r = await o.run(o.as, tool, args);
		const { ok, again, changed, error, screens } = r;
		o.steps.push({ tool, input, ok, again, changed, error, screens });
		o.emit('step-done', { round: o.round, tool, ok, again, screens });
		o.convo.push({ role: 'tool', tool_call_id: c.id, content: toolText(r.result) });
		if (r.refused) return r.refused;
	}
	return null;
}
