// G (I-194) A gate change proposed on the wrong intent can be taken back. gate.withdraw removes
// an intent's proposed, not yet applied version or retirement of one gate: that intent's PR no
// longer measures it and its merge no longer activates it; other intents' changes to the same
// gate stay; the version itself stays, so the right intent can propose it. An applied change is
// refused (retire or define a new version instead), as is one that does not exist. Admins only.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';

let run: (name: string, input?: object) => Promise<any>;
let ci: (name: string, input: object, claims: object) => Promise<any>;
let runAs: (name: string, input: object, user: object) => Promise<any>;
let activeGate: typeof import('../test/helpers/active-gate').activeGate;
useLocal('gate-withdraw');
const admin = { id: 'u-a', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const traveler = { ...admin, id: 'u-t', name: 'Tim', role: 'traveler', liveRole: 'traveler' };
// Each call is a new run: a run's plan is pinned when it is first asked for (I-76).
let runs = 0;
const pr = (n: number) => ({
	sha: 'c'.repeat(40),
	ref: `refs/pull/${n}/merge`,
	pr: n,
	event: 'pull_request',
	runId: String(++runs)
});
const def = (source: string, more: object = {}) => ({
	title: 'Holds',
	runner: 'test',
	spec: { path: 'gates/x.test.ts' },
	rule: '== 1',
	strength: 'tested',
	scope: 'global',
	source: { base64: Buffer.from(source).toString('base64') },
	...more
});

beforeAll(async () => {
	const ops: any = await import('../api/ops');
	runAs = (name, input, user) => ops.runOp(name, input, user);
	run = (name, input = {}) => ops.runOp(name, input, admin);
	ci = (name, input, claims) => ops.runCiOp(name, input, claims);
	({ activeGate } = await import('../test/helpers/active-gate'));
}, 30_000);

const plan = async (n: number) =>
	Object.fromEntries(
		(await ci('gate.plan', {}, pr(n))).gates.map((g: any) => [g.name, g.def_hash])
	);
const intentOn = async (title: string, n: number) => {
	const i = await run('intent.create', { title });
	await run('intent.update', { intent: i.id, pr_number: n });
	return i;
};

test('a change proposed on the wrong intent is withdrawn; the right intent proposes it', async () => {
	const kept = await activeGate(admin, def('// v1'));
	const name = (await run('gate.get', { id: kept.id })).name;
	const wrong = await intentOn('Identities', 11);
	const other = await intentOn('Stricter', 12);
	const v2 = await run('gate.define', def('// v2', { id: kept.id, intent: wrong.id }));
	const fresh = await run('gate.define', def('// egress', { intent: wrong.id }));
	const freshName = (await run('gate.get', { id: fresh.id })).name;
	const v3 = await run('gate.define', def('// v3', { id: kept.id, intent: other.id }));
	expect((await plan(11))[name]).toBe(v2.def_hash);
	expect((await plan(11))[freshName]).toBe(fresh.def_hash);

	await run('gate.withdraw', { id: kept.id, intent: wrong.id });
	await run('gate.withdraw', { id: freshName, intent: 'I-' + (await seqOf(wrong.id)) });
	const after = await plan(11);
	expect(after[name]).toBe(kept.def_hash);
	expect(after[freshName]).toBeUndefined();
	// Another intent's change to the same gate stays.
	expect((await plan(12))[name]).toBe(v3.def_hash);
	// The trace says so on the intent.
	const trace = (await run('intent.get', { intent: wrong.id })).trace.map((t: any) => t.title);
	expect(trace).toContain(`${name}: proposed version withdrawn`);
	expect(trace).toContain(`${freshName}: proposed version withdrawn`);

	// The version itself stays: the right intent proposes it, and its PR measures it.
	const right = await intentOn('Egress', 13);
	const again = await run('gate.define', def('// egress', { id: fresh.id, intent: right.id }));
	expect(again.def_hash).toBe(fresh.def_hash);
	expect((await plan(13))[freshName]).toBe(fresh.def_hash);

	// Nothing left to withdraw.
	await expect(run('gate.withdraw', { id: kept.id, intent: wrong.id })).rejects.toThrow(
		'not_found'
	);
	// Applied at merge: refused, the history is the judge's.
	await ci(
		'gate.apply',
		{ pr: 12 },
		{ ...pr(12), ref: 'refs/heads/main', pr: null, event: 'push' }
	);
	await expect(run('gate.withdraw', { id: kept.id, intent: other.id })).rejects.toThrow(/applied/);
});

test('admins only', async () => {
	const i = await intentOn('Someone else', 21);
	const g = await run('gate.define', def('// t', { intent: i.id }));
	await expect(runAs('gate.withdraw', { id: g.id, intent: i.id }, traveler)).rejects.toThrow(
		'forbidden'
	);
	const { matrix } = await import('../api/access');
	const holders = Object.entries(matrix())
		.filter(([, caps]) => (caps as string[]).includes('gate.withdraw'))
		.map(([group]) => group);
	expect(holders).toEqual(['admin']);
});

async function seqOf(id: string): Promise<string> {
	return String((await run('intent.get', { intent: id })).seq);
}
