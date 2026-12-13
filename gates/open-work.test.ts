import { expect, test } from 'bun:test';
import { b64, gateDef } from '../test/helpers/fixtures';
import { closeWork } from '../test/helpers/close-work';
import { useLocal } from '../test/helpers/local';
const { run, ctx, sql } = useLocal('gate-openwork');
/** A defined intent in working with one todo and one gate of its own, on PR n. */
async function building(n: number, todo = 'Write it') {
	const { id } = await run('intent.create', {
		title: `Work ${n}`,
		research: 'Read.',
		goal: '## First principles\nOne check.'
	});
	const t = await run('todo.add', { intent: id, title: todo });
	const g = await run('gate.define', {
		...gateDef(`gates/works-${n}.test.ts`, {
			title: `works ${n}`,
			source: { base64: b64(`// works ${n}`) }
		}),
		intent: id
	});
	await run('intent.move', { intent: id, state: 'defined' });
	await run('intent.move', { intent: id, state: 'working' });
	await run('intent.update', { intent: id, pr_number: n });
	const name = (await run('intent.get', { intent: id })).gates.find((x: any) => x.id === g.id).name;
	return { id: id as string, todo: t.id as string, gate: name as string };
}

test('Live names every unresolved todo and failed required gate independently', async () => {
	const { openWork } = await import('../api/ops/open-work');
	const w = await building(501, 'Write the parser');
	await closeWork(w.id);
	await run('todo.update', { id: w.todo, done: false });
	expect(await openWork(ctx, w.id)).toEqual(['todo: Write the parser']);
	await run('todo.update', { id: w.todo, done: true });
	expect(await openWork(ctx, w.id)).toEqual([]);
	await sql("update verdict set pass=false,value=0 where commit_sha='fixture'");
	expect(await openWork(ctx, w.id)).toEqual(['gate: ' + w.gate]);
	await expect(run('intent.move', { intent: w.id, state: 'merged' })).rejects.toThrow(
		'open_work: gate: ' + w.gate
	);
});
test('intent.move past working refuses open work with the same list; a move back is free', async () => {
	const w = await building(503, 'Ship the thing');
	const past = (state: string) => run('intent.move', { intent: w.id, state });
	for (const state of ['merged', 'proposal', 'shipping', 'live'])
		await expect(past(state)).rejects.toThrow(`open_work: todo: Ship the thing; gate: ${w.gate}`);
	await run('todo.update', { id: w.todo, done: true });
	await expect(past('merged')).rejects.toThrow(`open_work: gate: ${w.gate}`);
	// Green on its PR: nothing is open, the move goes through.
	await closeWork(w.id);
	await past('merged');
	expect((await run('intent.get', { intent: w.id })).state).toBe('merged');
	// A revert: back to working with new open work is allowed, and forward is refused again.
	const late = await run('todo.add', { intent: w.id, title: 'Fix the revert' });
	await past('working');
	expect((await run('intent.get', { intent: w.id })).state).toBe('working');
	await expect(past('merged')).rejects.toThrow('open_work: todo: Fix the revert');
	await run('todo.update', { id: late.id, drop: 'Not needed after all' });
	await past('merged');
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
