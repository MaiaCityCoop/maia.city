import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { useLocal } from '../test/helpers/local';
import { COLUMNS, columnOf } from '../src/lib/stages';

const { run: runOp } = useLocal('delegation-board', {
	as: { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false }
});
test('delegation stays visible on its card and creates no separate stage', () => {
	const board = readFileSync('src/lib/IntentBoard.svelte', 'utf8');
	expect(board).toContain('columnOf(');
	expect(board).toContain('COLUMNS');
	expect(board).toContain('delegated to');
	expect(COLUMNS).not.toContain('delegated');
	const idea = { state: 'idea' as const, delegate_to: 'claude' };
	expect(columnOf(idea, false)).toBe('idea');
	expect(columnOf(idea, true)).toBe('working');
});

test('opening a PR clears the delegation and says so on the trace', async () => {
	const i = await runOp('intent.create', { title: 'Delegated then built' });
	await runOp('intent.delegate', { intent: i.id, to: 'claude' });
	await runOp('intent.update', { intent: i.id, branch: 'aven/x' });
	const row = async () =>
		(await runOp('intent.list', {})).find((x: { id: string }) => x.id === i.id);
	expect((await row()).delegate_to).toBe('claude');
	await runOp('intent.update', { intent: i.id, pr_number: 4242 });
	const after = await row();
	expect([after.delegate_to, after.delegated_at, after.pr_number]).toEqual([null, null, 4242]);
	const trace = (await runOp('intent.get', { intent: i.id })).trace;
	expect(trace.some((t: { title: string }) => /delegation cleared.*#4242/i.test(t.title))).toBe(
		true
	);
});

test('setting a PR on an undelegated intent writes no extra trace', async () => {
	const i = await runOp('intent.create', { title: 'Never delegated' });
	await runOp('intent.update', { intent: i.id, pr_number: 4343 });
	const trace = (await runOp('intent.get', { intent: i.id })).trace;
	expect(trace.some((t: { title: string }) => /delegation cleared/i.test(t.title))).toBe(false);
});
