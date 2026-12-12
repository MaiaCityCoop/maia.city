// I-353: main's push runs finish out of order. When a later main commit's run reports first and
// tightens a ratchet's baseline, an earlier commit that changed nothing must not turn red against a
// baseline its own history never reached (f209ed8, G-242 14 against 13, 2026-12-10). On a main push
// a value no worse than main's passing verdict at the commit's first parent passes. A red parent
// gives no such base, so a violation main still holds stays red; a commit worse than its parent
// fails; the baseline still only tightens (G-2).
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';

useLocal('main-order');
let ci: (name: string, input: object, claims: object) => Promise<any>;
let gate: { id: string; def_hash: string };
const parents = new Map<string, string[]>();

beforeAll(async () => {
	const ops: any = await import('../api/ops');
	const { setForge } = await import('../api/forge');
	setForge({
		check: async () => {},
		pulls: async () => ({}),
		commit: async (sha) => ({ tree: `tree-${sha}`, parents: parents.get(sha) ?? [] })
	});
	const { activeGate } = await import('../test/helpers/active-gate');
	const admin = { id: 'u-mo', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
	gate = await activeGate(admin, {
		title: 'Data states',
		runner: 'metric',
		spec: { path: 'gates/y.ts' },
		rule: '<= 100',
		strength: 'measured',
		scope: 'global',
		source: { base64: Buffer.from('main ratchet order').toString('base64') }
	});
	ci = (name, input, claims) => ops.runCiOp(name, input, claims);
});

const sha = (c: string) => c.repeat(40);
/** A push to main of commit c, whose first parent is `parent`. */
const main = (c: string, parent?: string) => {
	if (parent) parents.set(sha(c), [sha(parent)]);
	return { sha: sha(c), ref: 'refs/heads/main', pr: null, event: 'push', runId: `main-${c}` };
};
const report = async (claims: object, value: number) => {
	await ci('gate.plan', {}, claims);
	const { results } = await ci(
		'gate.reports',
		{ reports: [{ gate_id: gate.id, def_hash: gate.def_hash, value }] },
		claims
	);
	if (results[0].error) throw new Error(results[0].error);
	return results[0].verdict as { pass: boolean; limit: number; tightened: boolean };
};

test("a later commit's run that tightens first does not turn an unchanged earlier commit red", async () => {
	// a is green at 14. b (on a) and c (on b) are pushed; c lowers it to 13 and its run reports first.
	expect((await report(main('a'), 14)).pass).toBe(true);
	main('b', 'a');
	const c = await report(main('c', 'b'), 13);
	expect(c.pass).toBe(true);
	expect(c.tightened).toBe(true);
	// b changed nothing: it is held to its green parent, not to c's baseline.
	const b = await report(main('b', 'a'), 14);
	expect(b.pass).toBe(true);
	expect(b.limit).toBe(14);
	// ... and it does not move the baseline back.
	expect(b.tightened).toBe(false);
});

test('a commit worse than its green parent still fails', async () => {
	expect((await report(main('d', 'c'), 14)).pass).toBe(false);
});

test('a red parent gives no base: a violation main still holds stays red', async () => {
	// d is red at 14 against the baseline 13; e on d changes nothing and is still red.
	expect((await report(main('e', 'd'), 14)).pass).toBe(false);
});

test('a parent main never judged: the baseline decides, as before', async () => {
	expect((await report(main('f', '5'), 14)).pass).toBe(false);
	expect((await report(main('g', 'c'), 13)).pass).toBe(true);
});
