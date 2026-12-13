// G (I-12) Delegation: avenMAIA (or an admin) delegates an idea to Claude; the Claude session
// that takes it writes the definition. The board lists it as delegated; the delegation is
// traced; travelers cannot delegate; delivered intents cannot be delegated.
import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
import { gateDef } from '../test/helpers/fixtures';
const {
	run: runOp,
	activate,
	start,
	signature,
	actors: { admin, traveler }
} = liveRelease('gate-delegate');
const maia = { ...admin, agent: true, client: 'avenMAIA', session: 'avenmaia-1' };

async function defined(title: string) {
	const i = await runOp(
		'intent.create',
		{ title, goal: '## First principles\nKeep it small.', research: 'r' },
		admin
	);
	const g = await runOp(
		'gate.define',
		gateDef('gates/x.test.ts', {
			title: `${title} holds`,
			source: { base64: Buffer.from('x').toString('base64') }
		}),
		admin
	);
	await runOp('intent.require', { intent: i.id, gate: g.id }, admin);
	await runOp('todo.add', { intent: i.id, title: 't' }, admin);
	await runOp('intent.move', { intent: i.id, state: 'defined' }, admin);
	return i.id as string;
}

test('avenMAIA delegates a defined intent to Claude; the board shows it and the trace says who', async () => {
	const id = await defined('Build the widget');
	const w = await runOp(
		'intent.delegate',
		{ intent: id, to: 'claude', note: 'Small and well defined' },
		maia
	);
	expect(String(w.txid)).toMatch(/^\d+$/);
	const row = (await runOp('intent.list', {}, admin)).find((i: { id: string }) => i.id === id);
	expect(row.delegate_to).toBe('claude');
	expect(row.delegated_at).toBeTruthy();
	const t = (await runOp('intent.get', { intent: id }, admin)).trace.find((x: { title: string }) =>
		/delegated to claude/i.test(x.title)
	);
	expect([t.actor, t.agent]).toEqual(['Ada', 'avenMAIA']);
});

test('undelegating clears it', async () => {
	const id = await defined('Second');
	await runOp('intent.delegate', { intent: id, to: 'claude' }, admin);
	await runOp('intent.delegate', { intent: id, to: null }, admin);
	const row = (await runOp('intent.list', {}, admin)).find((i: { id: string }) => i.id === id);
	expect(row.delegate_to).toBeNull();
});

test('an idea is delegable; a delivered intent is not; travelers cannot delegate', async () => {
	const idea = await runOp('intent.create', { title: 'Vague' }, admin);
	await runOp('intent.delegate', { intent: idea.id, to: 'claude' }, maia);
	const row = (await runOp('intent.list', {}, admin)).find((i: { id: string }) => i.id === idea.id);
	expect([row.state, row.delegate_to]).toEqual(['idea', 'claude']);
	const id = await defined('Third');
	await expect(runOp('intent.delegate', { intent: id, to: 'claude' }, traveler)).rejects.toThrow(
		'forbidden'
	);
	await runOp('intent.move', { intent: id, state: 'archived' });
	await expect(runOp('intent.delegate', { intent: id, to: 'claude' }, admin)).rejects.toThrow(
		'not_delegable'
	);
	await activate();
	const live = await start('c');
	await live.finish();
	await live.attest();
	await runOp('release.sign', await signature());
	await live.observe();
	expect(await live.phase()).toBe('live');
	for (const to of ['claude', null])
		await expect(runOp('intent.delegate', { intent: live.id, to }, admin)).rejects.toThrow(
			'revision_pinned'
		);
});
