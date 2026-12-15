// I-211: the one place an op is observed. Every run through runOp or runCiOp writes one 'op' line
// through api/log.ts (the op, its duration in ms, ok or the error's code, the principal's kind:
// never who), and its result is checked against the invariants below. Outbound calls are counted
// apart, by egress() (api/services/transport.ts).
import { config } from '../config';
import { invariant } from '../invariant';
import { log } from '../log';
import { OpError } from './registry';

export type Principal = 'person' | 'agent' | 'ci' | 'system';

type Check = (result: unknown, input: Record<string, unknown>) => [boolean, string] | null;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

/** A paged op (I-198) never answers more rows than its limit, in any list it returns. */
const withinLimit: Check = (result, input) => {
	if (typeof input.limit !== 'number') return null;
	const lists = Array.isArray(result)
		? [result]
		: isObject(result)
			? Object.values(result).filter(Array.isArray)
			: [];
	return [lists.every((l) => l.length <= (input.limit as number)), 'paged.within_limit'];
};

/** Invariants by op name, checked on every result; withinLimit applies to every op. */
const CHECKS: Record<string, Check> = {};

/** Checks one op's result; each broken invariant is logged and counted with the op's name. */
export function checkResult(op: string, input: unknown, result: unknown) {
	const fields = isObject(input) ? input : {};
	for (const check of [withinLimit, CHECKS[op]]) {
		const verdict = check?.(result, fields);
		if (verdict) invariant(verdict[0], verdict[1], { op });
	}
}

/** The code an error is logged by: an OpError's code up to its detail, else the error's name. */
const codeOf = (e: unknown) =>
	e instanceof OpError ? e.code.split(':')[0] : e instanceof Error ? e.name : 'error';

/** Under bun test the op lines stay quiet (a test may turn them on); invariants are checked always. */
export const opTrace = { quiet: config.strictInvariants };

/**
 * Runs one op (run answers its parsed input and its result), checks the result and writes its one
 * trace line with its duration. A refusal before the op runs is traced too.
 */
export async function observed(
	op: string,
	principal: Principal,
	run: () => Promise<[unknown, unknown]>
): Promise<unknown> {
	const started = performance.now();
	const line = (outcome: Record<string, unknown>) => {
		if (opTrace.quiet) return;
		log('info', 'op', { op, principal, ms: Math.round(performance.now() - started), ...outcome });
	};
	let answer: [unknown, unknown];
	try {
		answer = await run();
	} catch (e) {
		line({ ok: false, code: codeOf(e) });
		throw e;
	}
	line({ ok: true });
	checkResult(op, ...answer);
	return answer[1];
}
