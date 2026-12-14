import { expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const ada: User = { id: 'u-flow-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const bob: User = { ...ada, id: 'u-flow-bob', name: 'Bob' };
const { run, sql } = useLocal('gate-board-flow', { as: ada });

const state = async (id: string) => (await run('intent.get', { intent: id })).state;
const moves = async (id: string) =>
	(await run('intent.get', { intent: id })).trace
		.filter((t: { kind: string }) => t.kind === 'state')
		.map((t: { title: string; description: string }) => `${t.title}: ${t.description}`);

/** An idea with everything intent.move needs to leave idea. */
async function readyIdea(title: string) {
	const i = await run('intent.create', { title });
	const gate = await run('gate.define', gateDef('gates/x.test.ts', { title: `${title} gate` }));
	await run('intent.require', { intent: i.id, gate: gate.id });
	await run('intent.update', {
		intent: i.id,
		research: 'r',
		// v2 (I-62): the claim holder lists the files it will touch.
		goal: `g\n\n## First principles\n\nCuts nothing.\n\n## Touches\n\n- \`flow/${title.replace(/\W+/g, '-')}.md\``
	});
	await run('todo.add', { intent: i.id, title: 't' });
	return i;
}

test('seven columns keep signed deployments separate from unsigned proposals', async () => {
	const { columnOf, COLUMNS, COLUMN_LABEL } = await import('../src/lib/stages');
	expect(COLUMNS.map((k) => COLUMN_LABEL[k])).toEqual([
		'Ideas',
		'Building',
		'Reviewing',
		'Verifying',
		'Proposal',
		'Shipping',
		'Live'
	]);
	const delegated = { state: 'idea' as const, delegate_to: 'claude' };
	expect(columnOf(delegated, false)).toBe('idea');
	expect(columnOf(delegated, true)).toBe('working');
	expect(columnOf({ state: 'defined' }, false)).toBe('working');
	for (const state of ['merged', 'proposal', 'shipping'] as const)
		expect(columnOf({ state }, false)).toBe('working');
	for (const state of ['idea', 'working', 'live', 'archived'] as const)
		expect(columnOf({ state }, false)).toBe(state);
});

test('the claim holder defining an idea moves it on to working', async () => {
	const i = await readyIdea('Defined by its holder');
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	await run('intent.claim', { intent: i.id });
	await run('intent.move', { intent: i.id, state: 'defined' });
	expect(await state(i.id)).toBe('working');
	expect((await moves(i.id)).sort()).toEqual([
		'defined -> working: Defined by its claim holder',
		'idea -> defined: '
	]);
});

test('anyone else defining it leaves it in defined', async () => {
	const free = await readyIdea('Defined with no claim');
	await run('intent.move', { intent: free.id, state: 'defined' });
	expect(await state(free.id)).toBe('defined');

	const held = await readyIdea('Held by Ada, defined by Bob');
	await run('intent.delegate', { intent: held.id, to: 'claude' });
	await run('intent.claim', { intent: held.id });
	// I-201: while Ada holds it, Bob may not define it at all.
	await expect(run('intent.move', { intent: held.id, state: 'defined' }, bob)).rejects.toThrow(
		'claimed'
	);
	expect(await state(held.id)).toBe('idea');
});

test('an open PR on a defined intent means working; other updates leave the state', async () => {
	const i = await run('intent.create', { title: 'Built without a claim', state: 'defined' });
	await run('intent.update', { intent: i.id, title: 'Renamed', branch: 'aven/x' });
	expect(await state(i.id)).toBe('defined');
	await run('intent.update', { intent: i.id, pr_number: null });
	expect(await state(i.id)).toBe('defined');
	await run('intent.update', { intent: i.id, pr_number: 5801 });
	expect(await state(i.id)).toBe('working');
	expect(await moves(i.id)).toEqual(['defined -> working: PR #5801 opened']);

	// Historical delivery predates the stream. PR metadata must leave it untouched.
	const [merged] = await sql(
		"INSERT INTO intent (id,title,state) VALUES (gen_random_uuid(),'Already merged','merged') RETURNING id"
	);
	await run('intent.update', { intent: merged.id, pr_number: 5802 });
	expect(await state(merged.id)).toBe('merged');
});
