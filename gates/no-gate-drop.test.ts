// I-91: neither changing scope nor unlinking a requirement may shrink the measured policy.
import { expect, test } from 'bun:test';
import { activeGate } from '../test/helpers/active-gate';
import { activate } from '../test/helpers/snapshot';
import { gateDef } from '../test/helpers/fixtures';
import { actors, useLocal } from '../test/helpers/local';

const { agent, admin: person } = actors;
const { run, ctx, sql } = useLocal('no-drop', { as: agent });
const def = (title: string, more: object = {}) =>
	gateDef(`gates/${title}.test.ts`, { title, ...more });
const planned = async () => {
	const { plannedGates } = await import('../api/ops/gates');
	return (await plannedGates(ctx, null)).map((g) => g.gate_id);
};
test('neither a person nor an agent can unlink a historical delivered requirement or a pinned Live requirement', async () => {
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { register } = await import('../api/ops/snapshot');
	const gate = await activeGate(agent, def('kept'));
	const { id } = await run('intent.create', { title: 'Required', state: 'working' });
	await run('intent.require', { intent: id, gate: gate.id });
	const retained = async (error: string) => {
		expect(await planned()).toContain(gate.id);
		for (const user of [agent, person])
			await expect(
				run('ref.remove', { from: id, rel: 'requires', to: gate.id }, user)
			).rejects.toThrow(error);
		expect((await run('intent.get', { intent: id })).gates).toContainEqual(
			expect.objectContaining({ id: gate.id })
		);
		expect(await planned()).toContain(gate.id);
	};
	// Only migration data has a stored delivered label.
	await sql("update intent set state='merged' where id=$1", [id]);
	await retained('gate_pipeline');
	await run('intent.move', { intent: id, state: 'working', why: 'Repair' });
	const plan = await policyPlan(ctx, id);
	const ref = { from: id, rel: 'requires', to: gate.id };
	await run('ref.remove', ref);
	expect((await policyPlan(ctx, id)).required).toEqual(plan.required);
	await register(ctx.db.pool, plan);
	await activate(sql, plan.policy);
	expect(await planned()).toContain(gate.id);
	expect((await policyPlan(ctx, id)).required).toEqual(plan.required);
	await run('intent.require', { intent: id, gate: gate.id });
	await sql('select delivery.admit($1,$2,$3)', [id, '6'.repeat(40), '3'.repeat(64)]);
	await retained('revision_pinned');
});

test('an intent still being built may drop a gate it required', async () => {
	const g = await activeGate(agent, def('optional'));
	const i = await run('intent.create', { title: 'Building' });
	await run('intent.require', { intent: i.id, gate: g.id });
	await run('ref.remove', { from: i.id, rel: 'requires', to: g.id });
	expect((await run('intent.get', { intent: i.id })).gates.map((x: any) => x.id)).not.toContain(
		g.id
	);
});

test("an active gate's scope is not narrowed outside its intent", async () => {
	const g = await activeGate(agent, def('wide', { scope: 'global' }));
	await expect(
		run('gate.define', def('wide', { id: g.id, scope: 'referenced' }), person)
	).rejects.toThrow('bad_input');
	expect((await run('gate.get', { id: g.id })).scope).toBe('global');
	expect(await planned()).toContain(g.id);
});
