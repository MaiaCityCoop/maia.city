// G-26 (I-8) Agents pull work: one session holds an intent's claim at a time, under a lease.
// A claim returns the brief and a fencing token; it expires without heartbeats, and an
// expired or released claim can be taken by another session. Messages reach the holder
// through its inbox. v4 (I-187): any idea is claimable, delegated or not, and stays an idea.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { gateDef } from '../test/helpers/fixtures';
const {
	run: runOp,
	sql,
	actors: { agent: base, admin: person }
} = useLocal('gate-claims');
const one = { ...base, session: 'session-one' };
const two = { ...base, session: 'session-two' };

const fails = async (p: Promise<unknown>, code: string) => {
	const e = await p.then(
		() => null,
		(err: Error) => err
	);
	expect(e?.message ?? 'no error').toContain(code);
};

/** A defined intent: research, goal, a gate and a todo. */
async function defined(title: string) {
	const i = await runOp(
		'intent.create',
		{ title, goal: '## First principles\nKeep it small.', research: 'r' },
		person
	);
	const g = await runOp(
		'gate.define',
		gateDef('gates/x.test.ts', {
			title: `${title} holds`,
			source: { base64: Buffer.from('x').toString('base64') }
		}),
		person
	);
	await runOp('intent.require', { intent: i.id, gate: g.id }, person);
	await runOp('todo.add', { intent: i.id, title: 't' }, person);
	await runOp('intent.move', { intent: i.id, state: 'defined' }, person);
	return i.id as string;
}

test('a claim returns the brief, moves a defined intent to working, and excludes others', async () => {
	const id = await defined('Claimed work');
	const c = await runOp('intent.claim', { intent: id }, one);
	expect(c.brief.id).toBe(id);
	expect(Array.isArray(c.brief.todos)).toBe(true);
	expect(Array.isArray(c.brief.gates)).toBe(true);
	expect(typeof c.claim.token).toBe('number');
	expect(new Date(c.claim.expires_at).getTime()).toBeGreaterThan(Date.now());
	const after = await runOp('intent.get', { intent: id }, person);
	expect(after.state).toBe('working');
	expect(after.claim.session).toBe('session-one');
	expect(after.claim.agent).toBe('Claude Code');
	expect(after.trace.some((t: { title: string }) => /claimed/i.test(t.title))).toBe(true);

	await fails(runOp('intent.claim', { intent: id }, two), 'claimed');
	// Claiming again in the same session just renews it.
	const again = await runOp('intent.claim', { intent: id }, one);
	expect(again.claim.token).toBe(c.claim.token);
});

test('an idea is claimable, delegated or not; claiming it keeps it an idea until defined', async () => {
	const i = await runOp('intent.create', { title: 'Just an idea' }, person);
	const c = await runOp('intent.claim', { intent: i.id }, one);
	expect(c.brief.state).toBe('idea');
	expect(typeof c.claim.token).toBe('number');
	await fails(runOp('intent.claim', { intent: i.id }, two), 'claimed');
	const d = await runOp('intent.create', { title: 'A delegated idea' }, person);
	await runOp('intent.delegate', { intent: d.id, to: 'claude' }, person);
	expect((await runOp('intent.claim', { intent: d.id }, one)).brief.state).toBe('idea');
	const gone = await runOp('intent.create', { title: 'Archived' }, person);
	await runOp('intent.move', { intent: gone.id, state: 'archived' }, person);
	await fails(runOp('intent.claim', { intent: gone.id }, one), 'not_claimable');
});

test('heartbeats extend the lease; only the holder with the current token may', async () => {
	const id = await defined('Heartbeats');
	const c = await runOp('intent.claim', { intent: id }, one);
	await sql(`UPDATE claim SET expires_at = now() + interval '5 seconds' WHERE intent_id = $1`, [
		id
	]);
	const h = await runOp('intent.heartbeat', { intent: id, token: c.claim.token }, one);
	expect(new Date(h.expires_at).getTime()).toBeGreaterThan(Date.now() + 60_000);
	await fails(runOp('intent.heartbeat', { intent: id, token: c.claim.token }, two), 'not_holder');
	await fails(
		runOp('intent.heartbeat', { intent: id, token: c.claim.token + 1 }, one),
		'not_holder'
	);
});

test('an expired lease frees the intent; the old holder is fenced out', async () => {
	const id = await defined('Expiry');
	const c1 = await runOp('intent.claim', { intent: id }, one);
	await sql(`UPDATE claim SET expires_at = now() - interval '1 second' WHERE intent_id = $1`, [id]);
	const c2 = await runOp('intent.claim', { intent: id }, two);
	expect(c2.claim.token).toBeGreaterThan(c1.claim.token);
	await fails(runOp('intent.heartbeat', { intent: id, token: c1.claim.token }, one), 'not_holder');
	await fails(runOp('intent.release', { intent: id, token: c1.claim.token }, one), 'not_holder');
	const t = (await runOp('intent.get', { intent: id }, person)).trace;
	expect(t.some((r: { title: string }) => /expired/i.test(r.title))).toBe(true);
});

test('release frees the claim and is traced', async () => {
	const id = await defined('Release');
	const c = await runOp('intent.claim', { intent: id }, one);
	await runOp('intent.release', { intent: id, token: c.claim.token, why: 'done for now' }, one);
	expect((await runOp('intent.get', { intent: id }, person)).claim).toBeNull();
	await runOp('intent.claim', { intent: id }, two);
	const t = (await runOp('intent.get', { intent: id }, person)).trace;
	expect(t.some((r: { title: string }) => /released/i.test(r.title))).toBe(true);
});

test('messages reach the holder once, through its inbox', async () => {
	const id = await defined('Inbox');
	const c = await runOp('intent.claim', { intent: id }, one);
	await runOp('intent.message', { intent: id, body: 'Please also cover the empty case.' }, person);
	await runOp('intent.message', { intent: id, body: 'And rebase on main.' }, person);
	const first = await runOp('intent.inbox', { intent: id, token: c.claim.token }, one);
	expect(first.messages.map((m: { body: string }) => m.body)).toEqual([
		'Please also cover the empty case.',
		'And rebase on main.'
	]);
	expect((await runOp('intent.inbox', { intent: id, token: c.claim.token }, one)).messages).toEqual(
		[]
	);
	await fails(runOp('intent.inbox', { intent: id, token: c.claim.token }, two), 'not_holder');
});

test('the board shows who holds each claim and until when', async () => {
	const id = await defined('On the board');
	await runOp('intent.claim', { intent: id }, one);
	const row = (await runOp('intent.list', {}, person)).find((i: { id: string }) => i.id === id);
	expect(row.claim_agent).toBe('Claude Code');
	expect(row.claim_actor).toBe('Ada');
	expect(row.claim_expires_at).toBeTruthy();
});
