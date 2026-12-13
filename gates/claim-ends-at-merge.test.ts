// G (I-245) A claim ends when its intent lands, for every client. Seen 2026-12-09: I-230 went
// working -> merged -> proposal -> shipping -> live by 22:43 UTC while the claim a local session
// took at 22:21 with lease_s 3600 ran on until 23:21; I-234 sat in Proposal held until released by
// hand. G-91's release at merge lived only in the maia mod, so cloud workers and connector
// sessions kept delivered intents fenced (I-201) for up to an hour, and a hand-back to working
// could not be claimed. Now live ends the claim itself, in the move, whoever makes it.
import { expect, test } from 'bun:test';
import { ada, bob, useBrain } from '../test/helpers/brain';

const { run, sql } = useBrain('claim-ends-at-merge');

const refusal = (p: Promise<unknown>) =>
	p.then(
		() => null,
		(e: { message?: string; code?: string }) => e.message ?? e.code
	);

/** An intent in working, claimed by Ada for an hour, as a cloud worker holds it. */
async function held(title: string) {
	const i = await run('intent.create', { title });
	await sql(`UPDATE intent SET state = 'working' WHERE id = $1`, [i.id]);
	const { claim } = await run('intent.claim', { intent: i.id, lease_s: 3600 });
	return { id: i.id as string, token: claim.token as number };
}

test('moved to merged (as CI does), the claim ends and says so in the trace', async () => {
	const i = await held('Lands on main');
	const { moveIntent } = await import('../api/ops/intent-state');
	const { getAdapters } = await import('../api/adapters');
	await moveIntent(
		{ db: getAdapters().db, user: { ...ada, session: undefined, id: 'ci', name: 'CI' } } as never,
		i.id,
		'working',
		'merged',
		'PR #1 landed on main'
	);
	const after = await run('intent.get', { intent: i.id });
	expect(after.claim).toBeNull();
	expect(after.trace.map((t: { title: string }) => t.title)).toContain(
		'Claim of Claude Code ended: merged'
	);
	// The state record stays the newest (G-21).
	expect(after.trace[0].title).toBe('working -> merged');
	// Nothing renews it: the old holder's heartbeat is refused.
	expect(await refusal(run('intent.heartbeat', { intent: i.id, token: i.token }))).toMatch(
		/not_holder|not_claimable/
	);
	// Another session edits and appends trace freely.
	await run('trace.append', { intent: i.id, kind: 'note', title: 'Next is checking it' }, bob);
	await run('intent.update', { intent: i.id, goal: 'Bob notes the merge' }, bob);
	// Promotions beyond merged find nothing held.
	await run('intent.move', { intent: i.id, state: 'proposal' }, bob);
	expect((await run('intent.get', { intent: i.id })).claim).toBeNull();
});

test('archived by its holder, the claim ends too', async () => {
	const i = await held('Dropped');
	await run('intent.move', { intent: i.id, state: 'archived', why: 'not needed' });
	const after = await run('intent.get', { intent: i.id });
	expect(after.claim).toBeNull();
	expect(after.trace.map((t: { title: string }) => t.title)).toContain(
		'Claim of Claude Code ended: archived'
	);
});

test('a hand-back to working starts free: the next worker claims at once', async () => {
	const i = await held('Red on next');
	await sql(`UPDATE intent SET state = 'merged' WHERE id = $1`, [i.id]);
	// Even a claim that survived a move made before this rule is neither renewed nor fences.
	await run('trace.append', { intent: i.id, kind: 'note', title: 'Late note by the old holder' });
	expect(await refusal(run('intent.heartbeat', { intent: i.id, token: i.token }))).toMatch(
		/not_claimable: merged/
	);
	await run('intent.move', { intent: i.id, state: 'working', why: 'red on next' }, bob);
	const { claim } = await run('intent.claim', { intent: i.id }, bob);
	expect(claim.token).toBeGreaterThan(i.token);
});
