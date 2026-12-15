// G (I-211, ladder family 5 of I-186) Runtime invariants on op results, and one trace line per op.
// What this pins:
//   - invariant(cond, name, fields) in api/invariant.ts: a broken one is logged as one 'invariant'
//     event through api/log.ts and counted (invariantStats); while serving it never throws to the
//     caller, under bun test it throws, so every test that runs an op checks its invariants.
//   - every op run through runOp writes one 'op' line: the op, its duration in ms, ok or the
//     error's code, and the principal's kind (person or agent), never who it was.
//   - the first invariant on results: a paged op answers no list longer than its limit.
import { afterEach, beforeAll, expect, spyOn, test } from 'bun:test';
import { ada, useBrain } from '../test/helpers/brain';

const { run } = useBrain('op-invariants');

// Loaded after the local environment starts: api/config.ts reads it at load.
let config: typeof import('../api/config').config;
let invariant: typeof import('../api/invariant').invariant;
let invariantStats: typeof import('../api/invariant').invariantStats;
let checkResult: typeof import('../api/ops/observe').checkResult;
let opTrace: typeof import('../api/ops/observe').opTrace;
beforeAll(async () => {
	({ config } = await import('../api/config'));
	({ invariant, invariantStats } = await import('../api/invariant'));
	({ checkResult, opTrace } = await import('../api/ops/observe'));
});

/** The JSON lines written to one console method while fn runs. */
async function linesOf(method: 'log' | 'error', fn: () => Promise<unknown>) {
	const spy = spyOn(console, method).mockImplementation(() => {});
	try {
		await fn().catch(() => {});
		return spy.mock.calls.map((c) => JSON.parse(String(c[0])));
	} finally {
		spy.mockRestore();
	}
}

afterEach(() => {
	config.strictInvariants = true;
	opTrace.quiet = true;
});

test('a broken invariant throws under test, and is logged and counted', async () => {
	const before = invariantStats().byName['probe.sample'] ?? 0;
	const errors = await linesOf('error', async () =>
		invariant(false, 'probe.sample', { op: 'x.y' })
	);
	expect(() => invariant(false, 'probe.sample')).toThrow('invariant broken: probe.sample');
	expect(errors).toEqual([{ level: 'error', event: 'invariant', name: 'probe.sample', op: 'x.y' }]);
	expect(invariantStats().byName['probe.sample']).toBe(before + 2);
	invariant(true, 'probe.sample');
	expect(invariantStats().byName['probe.sample']).toBe(before + 2);
});

test('while serving a broken invariant never throws to the caller', () => {
	config.strictInvariants = false;
	const spy = spyOn(console, 'error').mockImplementation(() => {});
	expect(() => invariant(false, 'probe.serving')).not.toThrow();
	spy.mockRestore();
	expect(invariantStats().byName['probe.serving']).toBe(1);
	expect(invariantStats().total).toBeGreaterThanOrEqual(1);
});

test('every op writes one trace line with its duration and the principal kind, never who', async () => {
	opTrace.quiet = false;
	const ok = await linesOf('log', () => run('identity.list', { limit: 5 }));
	expect(ok).toHaveLength(1);
	expect(ok[0]).toMatchObject({ level: 'info', event: 'op', op: 'identity.list', ok: true });
	expect(ok[0].principal).toBe('agent');
	expect(typeof ok[0].ms).toBe('number');
	expect(ok[0].ms).toBeGreaterThanOrEqual(0);
	const line = JSON.stringify(ok[0]);
	for (const who of [ada.id, ada.name, ada.session]) expect(line).not.toContain(who);

	const person = { ...ada, agent: false, client: undefined };
	const refused = await linesOf('log', () => run('no.such_op', {}, person));
	expect(refused).toEqual([
		expect.objectContaining({ event: 'op', op: 'no.such_op', principal: 'person', ok: false })
	]);
	expect(refused[0].code).toBe('unknown_op');
	const bad = await linesOf('log', () => run('identity.list', { limit: -1 }));
	expect(bad[0]).toMatchObject({ op: 'identity.list', ok: false, code: 'bad_input' });
});

test('the first invariants hold on real results and catch broken ones', async () => {
	expect((await run('identity.list', { limit: 1 })).length).toBeLessThanOrEqual(1);

	expect(() => checkResult('identity.list', { limit: 1 }, [1, 2])).toThrow('paged.within_limit');
	expect(() => checkResult('member.list', { limit: 1 }, { members: [1, 2] })).toThrow(
		'paged.within_limit'
	);
	expect(() => checkResult('identity.list', { limit: 2 }, [1, 2])).not.toThrow();
	expect(() => checkResult('anything.else', {}, { rows: [1, 2, 3] })).not.toThrow();
});
