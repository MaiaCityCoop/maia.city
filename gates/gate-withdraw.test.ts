import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { activeGate, seedGateChanges } from '../test/helpers/active-gate';
const { run, ctx, actors } = useLocal('gate-withdraw');
const { admin, traveler } = actors;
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

const plan = async (id: string) => {
	const { plannedGates, RUNNABLE } = await import('../api/ops/gates');
	const { changesOf, overlay } = await import('../api/ops/gate-changes');
	const gates = await overlay(ctx, await plannedGates(ctx, id), await changesOf(ctx, id), RUNNABLE);
	return Object.fromEntries(gates.map((g: any) => [g.name, g.def_hash]));
};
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
	expect((await plan(wrong.id))[name]).toBe(v2.def_hash);
	expect((await plan(wrong.id))[freshName]).toBe(fresh.def_hash);

	await run('gate.withdraw', { id: kept.id, intent: wrong.id });
	await run('gate.withdraw', { id: freshName, intent: 'I-' + (await seqOf(wrong.id)) });
	const after = await plan(wrong.id);
	expect(after[name]).toBe(kept.def_hash);
	expect(after[freshName]).toBeUndefined();
	// Another intent's change to the same gate stays.
	expect((await plan(other.id))[name]).toBe(v3.def_hash);
	// The trace says so on the intent.
	const trace = (await run('intent.get', { intent: wrong.id })).trace.map((t: any) => t.title);
	expect(trace).toContain(`${name}: proposed version withdrawn`);
	expect(trace).toContain(`${freshName}: proposed version withdrawn`);

	// The version itself stays: the right intent proposes it, and its PR measures it.
	const right = await intentOn('Egress', 13);
	const again = await run('gate.define', def('// egress', { id: fresh.id, intent: right.id }));
	expect(again.def_hash).toBe(fresh.def_hash);
	expect((await plan(right.id))[freshName]).toBe(fresh.def_hash);

	// Nothing left to withdraw.
	await expect(run('gate.withdraw', { id: kept.id, intent: wrong.id })).rejects.toThrow(
		'not_found'
	);
	await seedGateChanges(admin, other.id);
	await expect(run('gate.withdraw', { id: kept.id, intent: other.id })).rejects.toThrow(/applied/);
});

test('admins only', async () => {
	const i = await intentOn('Someone else', 21);
	const g = await run('gate.define', def('// t', { intent: i.id }));
	await expect(run('gate.withdraw', { id: g.id, intent: i.id }, traveler)).rejects.toThrow(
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
