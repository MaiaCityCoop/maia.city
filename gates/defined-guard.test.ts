// G-11 (I-20) An intent can only become defined with research, a goal, written gates and todos.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { gateDef } from '../test/helpers/fixtures';
const { run } = useLocal('gate-defined-guard');
const gate = async (title: string) => {
	const g = await run(
		'gate.define',
		gateDef(`gates/${title}.test.ts`, {
			title,
			source: { base64: Buffer.from(title).toString('base64') }
		})
	);
	return g.id as string;
};

test('moving to defined needs research, a goal, a referenced gate and a todo', async () => {
	const { id } = await run('intent.create', { title: 'Half done' });
	await expect(run('intent.move', { intent: id, state: 'defined' })).rejects.toThrow(/not_defined/);

	await run('intent.update', {
		intent: id,
		goal: '## Goal\n\nSomething true.\n\n## First principles\n\nNothing extra.'
	});
	await expect(run('intent.move', { intent: id, state: 'defined' })).rejects.toThrow(/not_defined/);

	await run('intent.update', { intent: id, research: '## Context\n\nWhy and how.' });
	await expect(run('intent.move', { intent: id, state: 'defined' })).rejects.toThrow(/not_defined/);

	await run('intent.require', { intent: id, gate: await gate('guard-one') });
	await expect(run('intent.move', { intent: id, state: 'defined' })).rejects.toThrow(/not_defined/);

	await run('todo.add', { intent: id, title: 'Make guard-one pass' });
	await run('intent.move', { intent: id, state: 'defined' });
	expect((await run('intent.get', { intent: id })).state).toBe('defined');
});

test('the same holds for any later state reached from idea', async () => {
	const { id } = await run('intent.create', { title: 'Skipping ahead' });
	await expect(run('intent.move', { intent: id, state: 'working' })).rejects.toThrow(/not_defined/);
	await run('intent.move', { intent: id, state: 'archived' });
	expect((await run('intent.get', { intent: id })).state).toBe('archived');
});
