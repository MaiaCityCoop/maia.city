// G (I-91) Nobody drops or narrows an active gate outside the intent pipeline. I-73 removed
// gate.activate and the direct retire; two side paths were left. gate.define with an id used to
// rewrite an active gate's scope at once (global to referenced takes it out of every plan), and
// ref.remove could unlink a delivered intent's requires, which takes that gate out of every run.
// A delivered intent's gates are what main measures; they change only through a merged proposal.
import { expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { activeGate } from '../test/helpers/active-gate';
import { closeWork } from '../test/helpers/close-work';
import { gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const agent: User = { id: 'u-a', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const person: User = { ...agent, agent: false };
const { run, ctx } = useLocal('no-drop', { as: agent });
const def = (title: string, more: object = {}) =>
	gateDef(`gates/${title}.test.ts`, { title, ...more });
const planned = async () => {
	const { plannedGates } = await import('../api/ops/gates');
	return (await plannedGates(ctx, null)).map((g) => g.gate_id);
};
/** A merged intent that requires one active gate: main measures it. */
async function delivered(title: string) {
	const g = await activeGate(agent, def(title));
	const i = await run('intent.create', { title });
	await run('intent.update', {
		intent: i.id,
		goal: '## First principles\nKeep.',
		research: 'Why.'
	});
	await run('todo.add', { intent: i.id, title: 'Ship' });
	await run('intent.require', { intent: i.id, gate: g.id });
	await closeWork(i.id);
	await run('intent.move', { intent: i.id, state: 'merged' });
	return { intent: i.id as string, gate: g.id as string };
}

test("a delivered intent's requires cannot be unlinked, by an agent or a person", async () => {
	const d = await delivered('kept');
	expect(await planned()).toContain(d.gate);
	for (const user of [agent, person])
		await expect(
			run('ref.remove', { from: d.intent, rel: 'requires', to: d.gate }, user)
		).rejects.toThrow('gate_pipeline');
	expect(await planned()).toContain(d.gate);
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
