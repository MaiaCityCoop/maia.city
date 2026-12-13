// I-201: one intent, one builder. Seen 2026-12-09: I-181 and I-196 each got two builders and two
// PRs (#445 and a rebuild; #458 and #464). On I-196 a session that never claimed it wrote its
// design at 11:35, a worker claimed the free intent at 11:43, and both went on writing gates,
// moves and PRs. Now, while one session's lease runs, every other session is refused (claimed,
// naming the holder) on each edit of that intent: goal, state, todos, trace, links, gates. It may
// still leave the holder a message. The holder's own edits renew its lease, so the claim holds for
// the whole build; once released, anyone may edit again.
import { expect, test } from 'bun:test';
import { LEASE_S } from '../api/ops/intent-edit';
import { bob, useBrain } from '../test/helpers/brain';
import { gateDef } from '../test/helpers/fixtures';

const { run } = useBrain('one-builder');
const SOURCE = { base64: Buffer.from('console.log(0)\n').toString('base64') };
/** A metric gate on `i` (measured, == 0). */
const metric = (i: string, title: string, path: string) =>
	gateDef(path, {
		intent: i,
		title,
		runner: 'metric',
		rule: '== 0',
		source: SOURCE
	});

test('a second session is refused on every edit of a claimed intent, and nothing changes', async () => {
	const i = await run('intent.create', { title: 'Built by one session' });
	const todo = await run('todo.add', { intent: i.id, title: 'Before the claim' });
	await run('intent.claim', { intent: i.id });
	const gate = await run(
		'gate.define',
		metric(i.id, 'Holder gate', 'gates/arch/one-builder-holder.ts')
	);
	const before = await run('intent.get', { intent: i.id });

	const edits: [string, object][] = [
		['intent.update', { intent: i.id, goal: 'A second goal' }],
		['intent.move', { intent: i.id, state: 'archived' }],
		['todo.add', { intent: i.id, title: 'A second todo' }],
		['todo.update', { id: todo.id, done: true }],
		['todo.remove', { id: todo.id }],
		['trace.append', { intent: i.id, kind: 'decided', title: 'A second design' }],
		['ref.remove', { from: i.id, rel: 'todo', to: todo.id }],
		['intent.require', { intent: i.id, gate: gate.id }],
		['gate.define', metric(i.id, 'A second gate', 'gates/arch/one-builder-second.ts')],
		['gate.withdraw', { id: gate.id, intent: i.id }],
		['gate.retire', { id: gate.id, intent: i.id }]
	];
	for (const [op, input] of edits) {
		const refused = await run(op, input, bob).then(
			() => null,
			(e: { code?: string; message?: string }) => e.message ?? e.code
		);
		expect({ op, refused }).toMatchObject({
			op,
			refused: expect.stringMatching(/^claimed: Claude Code builds/)
		});
	}

	const after = await run('intent.get', { intent: i.id });
	expect([after.goal, after.state, after.todos, after.trace.length]).toEqual([
		before.goal,
		before.state,
		before.todos,
		before.trace.length
	]);
	// Talking to the holder is still open to anyone.
	await run('intent.message', { intent: i.id, body: 'I see you build it; here is a link.' }, bob);
});

test("the holder's own edits renew its lease, so the claim lasts the whole build", async () => {
	const i = await run('intent.create', { title: 'A long build' });
	const { claim } = await run('intent.claim', { intent: i.id, lease_s: 60 });
	await run('trace.append', { intent: i.id, kind: 'note', title: 'Still building' });
	const held = (await run('intent.get', { intent: i.id })).claim;
	expect(held.token).toBe(claim.token);
	// Claimed for 60 s, renewed to the full lease by the edit.
	expect(
		new Date(held.expires_at).getTime() - new Date(claim.expires_at).getTime()
	).toBeGreaterThan((LEASE_S - 90) * 1000);
});

test('a released or unclaimed intent may be edited by anyone', async () => {
	const free = await run('intent.create', { title: 'Nobody holds it' });
	await run('intent.update', { intent: free.id, goal: 'Bob writes freely' }, bob);
	const i = await run('intent.create', { title: 'Handed over' });
	const { claim } = await run('intent.claim', { intent: i.id });
	await run('intent.release', { intent: i.id, token: claim.token, why: 'done here' });
	await run('intent.update', { intent: i.id, goal: 'Bob goes on' }, bob);
	expect((await run('intent.get', { intent: i.id })).goal).toBe('Bob goes on');
});
