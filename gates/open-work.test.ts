import { expect, test } from 'bun:test';
import { gateDef, recordingForge } from '../test/helpers/fixtures';
import { seedGateChanges } from '../test/helpers/active-gate';
import { activate, dispatch, finishBatch, manifest } from '../test/helpers/snapshot';
import { useLocal } from '../test/helpers/local';
const head = '5'.repeat(40),
	branch = 'test/open-work';
const { run, ctx, sql, actors } = useLocal('gate-openwork', {
	forge: recordingForge({
		pulls: async () => ({
			501: {
				conflict: false,
				review: false,
				queued: false,
				checks: [],
				approved: { head, branch, review: 'approved' }
			}
		})
	}).forge
});
async function building(n: number, todo = 'Write it') {
	const { id } = await run('intent.create', { title: `Work ${n}`, state: 'working' });
	const t = await run('todo.add', { intent: id, title: todo });
	await run('gate.define', gateDef(`gates/works-${n}.test.ts`, { intent: id }));
	await run('intent.update', { intent: id, pr_number: n });
	return { id: id as string, todo: t.id as string };
}

test('even before activation, only Live assigns delivered states', async () => {
	const w = await building(503);
	const forged = crypto.randomUUID();
	const { moveIntent } = await import('../api/ops/intent-state');
	for (const state of ['merged', 'proposal', 'shipping', 'live']) {
		for (const action of [
			() => run('intent.create', { id: forged, title: 'Forged', state }),
			() => run('intent.move', { intent: w.id, state }),
			() => moveIntent(ctx, w.id, 'working', state, 'Bypass')
		])
			await expect(action()).rejects.toThrow('delivery_state_owned');
	}
	expect(await sql('select state from intent where id in ($1,$2)', [forged, w.id])).toEqual([
		{ state: 'working' }
	]);
	// A historical hand-back can still be repaired without losing the open todo.
	await sql("update intent set state='merged' where id=$1", [w.id]);
	await run('intent.move', { intent: w.id, state: 'working', why: 'Repair' });
	expect((await run('intent.get', { intent: w.id })).todos[0].done).toBe(false);
});

test('open todos and uncovered gates block submission independently, and failed verification blocks delivery', async () => {
	const { openTodos } = await import('../api/ops/open-work');
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { register } = await import('../api/ops/snapshot');
	const w = await building(501, 'Write the parser');
	await run('intent.update', { intent: w.id, branch });
	await run('intent.claim', { intent: w.id });
	const submit = () => run('intent.submit', { intent: w.id, head });
	expect(await openTodos(ctx, w.id)).toEqual([{ title: 'Write the parser' }]);
	await expect(submit()).rejects.toThrow('open_work');
	await run('todo.update', { id: w.todo, done: true });
	expect(await openTodos(ctx, w.id)).toEqual([]);
	const plan = await policyPlan(ctx, w.id);
	await register(ctx.db.pool, plan);
	await activate(sql, plan.policy);
	await expect(submit()).rejects.toThrow('policy_review_required');
	expect(await sql('select id from delivery.change')).toEqual([]);
	await seedGateChanges(actors.admin, w.id);
	await run('todo.update', { id: w.todo, done: false });
	await expect(submit()).rejects.toThrow('open_work');
	await run('todo.update', { id: w.todo, drop: 'Replaced by parser library' });
	expect((await submit()).revision_state).toBe('ready');
	const target = await dispatch({ ctx, sql }, head, manifest);
	const [key] = plan.required;
	await finishBatch(sql, target, plan.policy, '4'.repeat(64), { [key]: false }, [
		{ key, value: 0 }
	]);
	expect(await sql('select state from delivery.change where intent=$1', [w.id])).toEqual([
		{ state: 'failed' }
	]);
	expect(await run('release.pending')).toBeNull();
	await expect(run('intent.move', { intent: w.id, state: 'merged' })).rejects.toThrow(
		'delivery_state_owned'
	);
});

test('a todo is dropped with a reason, never removed once the intent is built', async () => {
	const w = await building(504, 'Maybe later');
	await expect(run('todo.update', { id: w.todo, drop: '' })).rejects.toThrow();
	await expect(run('todo.remove', { id: w.todo })).rejects.toThrow('open_work');
	await run('todo.update', { id: w.todo, drop: 'Covered by I-1' });
	const t = (await run('intent.get', { intent: w.id })).todos[0];
	expect(t).toMatchObject({ done: true, dropped: 'Covered by I-1' });
	// Ticking it again as done clears the reason: done and dropped are never both said.
	await run('todo.update', { id: w.todo, done: true });
	expect((await run('intent.get', { intent: w.id })).todos[0].dropped).toBeNull();
	// An idea's todos may still be removed: nothing is being built yet.
	const { id } = await run('intent.create', { title: 'Idea' });
	const t2 = await run('todo.add', { intent: id, title: 'Draft' });
	await run('todo.remove', { id: t2.id });
});
