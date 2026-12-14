// The two tools every agent gets, in one place: the MCP serves them to outside agents and
// avenMAIA (api/ai.ts) calls them in-process. Both run as the given user, through runOp.
// I-171: every call takes two standard read options, for every query op: each (one query per
// item, in one call) and fields (only the named paths). No op needs its own batch or projection.
import { getAdapters, type Runtime } from './adapters';
import { config } from './config';
import type { User } from './identity';
import { catalog, kindFor, OpError, runOp } from './ops';
import { keepHeld } from './ops/held';
import { log } from './log';

/** The most items one call's each may run. */
export const EACH_MAX = 200;
/** How many of them run at once. */
const EACH_AT_ONCE = 8;

export type OpCall = {
	op: string;
	input?: Record<string, unknown>;
	each?: Record<string, unknown>[];
	fields?: string[];
};
export type OpResult =
	| { op: string; ok: true; result: unknown }
	| { op: string; ok: false; error: string };

export function searchOps(user: User, query?: string) {
	return {
		env: config.env,
		you: { name: user.name, role: user.role },
		operations: catalog(query, user)
	};
}

/** Keeps only the named paths ("trace.title"); a list keeps them in each of its items. */
export function pick(value: unknown, fields: string[]): unknown {
	if (Array.isArray(value)) return value.map((v) => pick(v, fields));
	if (!value || typeof value !== 'object') return value;
	const wanted = new Map<string, string[]>();
	for (const path of fields) {
		const [head, ...rest] = path.split('.');
		wanted.set(head, [...(wanted.get(head) ?? []), rest.join('.')]);
	}
	const from = value as Record<string, unknown>;
	const out: Record<string, unknown> = {};
	for (const [head, rests] of wanted) {
		if (!(head in from)) continue;
		out[head] = rests.includes('') ? from[head] : pick(from[head], rests);
	}
	return out;
}

/** The top-level keys of a result, or of each item of a list result. */
const keysOf = (value: unknown): string[] =>
	(Array.isArray(value) ? value : [value])
		.filter((v): v is object => !!v && typeof v === 'object' && !Array.isArray(v))
		.flatMap((v) => Object.keys(v));

/**
 * I-233: fields of which none names a key of the result answered a list of empty objects, and
 * avenMAIA spent her turn guessing again. Refused instead, naming the keys the result has; an
 * empty result is no mistake.
 */
function project(value: unknown, fields: string[]) {
	const keys = new Set(keysOf(value));
	if (!keys.size || fields.some((f) => keys.has(f.split('.')[0]))) return pick(value, fields);
	const has = [...keys].slice(0, 40).join(', ');
	throw new OpError(
		400,
		`bad_input: fields ${fields.join(', ')} match nothing; the result has ${has}`
	);
}

const codeOf = (e: unknown) => {
	if (!(e instanceof OpError)) log('error', 'agent_tool.failed', { error: e });
	return e instanceof OpError ? e.code : 'internal';
};

/** Runs fn over items, at most `limit` at once, and answers in their order. */
async function inOrder<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
	const out: R[] = new Array(items.length);
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const i = next++;
			out[i] = await fn(items[i]);
		}
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	return out;
}

/** The keys a call may have; an op's own inputs go inside input. */
const CALL_KEYS = new Set(['op', 'input', 'each', 'fields']);

export async function runCall(user: User, call: OpCall, runtime: Runtime) {
	// One check for every caller (the MCP's schema, avenMAIA's model output): a model may send junk.
	// I-221: a key beside input was dropped and the op answered a bare bad_input; say where it goes.
	const stray = Object.keys(call).filter((k) => !CALL_KEYS.has(k));
	if (stray.length)
		throw new OpError(
			400,
			`bad_input: ${stray.join(', ')} ${stray.length > 1 ? 'belong' : 'belongs'} inside input`
		);
	const fields = Array.isArray(call.fields) ? call.fields.filter((f) => typeof f === 'string') : [];
	const shape = (r: unknown) => (fields.length ? project(r, fields) : r);
	if (call.each === undefined)
		return shape(await runOp(call.op, call.input ?? {}, user, undefined, runtime));
	if (!Array.isArray(call.each) || !call.each.every((i) => i && typeof i === 'object'))
		throw new OpError(400, 'bad_input: each is a list of inputs');
	if (kindFor(call.op, user) !== 'query') throw new OpError(400, 'each_is_for_queries');
	if (call.each.length > EACH_MAX) throw new OpError(400, 'each_too_long');
	return inOrder(call.each, EACH_AT_ONCE, (item) =>
		runOp(call.op, { ...call.input, ...item }, user, undefined, runtime).then(shape, (e) => ({
			error: codeOf(e)
		}))
	);
}

/**
 * Runs the calls in order and stops at the first error, which it reports. Then, for the session
 * holding a claim, renews its lease and adds the board's unread messages for it (I-280).
 */
export async function executeOps(user: User, calls: OpCall[], runtime: Runtime = getAdapters()) {
	const r = await runAll(user, calls, runtime);
	const board = await keepHeld(user, runtime);
	return board ? { ...r, board } : r;
}

/** The calls alone: avenMAIA's steps inside one call, which hands out no mail of the agent that called. */
export async function runAll(user: User, calls: OpCall[], runtime: Runtime) {
	const results: OpResult[] = [];
	for (const [i, call] of calls.entries()) {
		try {
			results.push({ op: call.op, ok: true, result: await runCall(user, call, runtime) });
		} catch (e) {
			results.push({ op: call.op, ok: false, error: codeOf(e) });
			return { results, stoppedAt: i };
		}
	}
	return { results };
}
