import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { b64, claims, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const person: User = { id: 'u-p', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run, ci } = useLocal('no-direct', { as: person });
const main = claims.main('c'.repeat(40), { runId: 'm1' });
const def = (more: object = {}) =>
	gateDef('gates/holds.test.ts', { title: 'Holds', scope: 'global', ...more });

test('there is no op that activates a gate by hand', async () => {
	const ops = await import('../api/ops');
	const names = ops.catalog().map((o: any) => o.name);
	expect(names).not.toContain('gate.activate');
	await expect(run('gate.activate', { id: 'G-1', def_hash: 'a'.repeat(64) })).rejects.toThrow(
		'unknown_op'
	);
});

test('a gate changes and retires only on an intent, even by a person', async () => {
	const draft = await run('gate.define', def());
	expect((await run('gate.get', { id: draft.id })).state).toBe('draft');
	await expect(run('gate.define', def({ id: draft.id, rule: '== 2' }))).rejects.toThrow(
		'bad_input'
	);
	await expect(run('gate.retire', { id: draft.id })).rejects.toThrow('bad_input');
});

test('nothing waits for a person to approve a gate', async () => {
	const d = await run('decision.list');
	expect(d).not.toHaveProperty('gates');
	expect(Array.isArray(d.intents)).toBe(true);
});

test('neither a PR nor CI can activate a draft', async () => {
	const i = await run('intent.create', { title: 'Adds a gate' });
	await run('intent.update', { intent: i.id, pr_number: 73 });
	const source = { base64: b64('// added') };
	const g = await run('gate.define', def({ intent: i.id, source }));
	expect((await run('gate.get', { id: g.id })).state).toBe('draft');
	await expect(ci('gate.apply', { pr: 73 }, main)).rejects.toThrow('unknown_op');
	expect((await run('gate.get', { id: g.id })).state).toBe('draft');
	const { seedGateChanges } = await import('../test/helpers/active-gate');
	await seedGateChanges(person, i.id);
	const after = await run('gate.get', { id: g.id });
	expect(after.state).toBe('active');
	expect(after.def_hash).toBe(g.def_hash);
});

test('the gate viewer and the board offer no approve or retire buttons', () => {
	const view = readFileSync(new URL('../src/lib/GateView.svelte', import.meta.url), 'utf8');
	expect(view.includes("'gate.activate'")).toBe(false);
	expect(view.includes("'gate.retire'")).toBe(false);
	const board = readFileSync(new URL('../src/lib/IntentBoard.svelte', import.meta.url), 'utf8');
	expect(board.includes('waits for approval')).toBe(false);
});
