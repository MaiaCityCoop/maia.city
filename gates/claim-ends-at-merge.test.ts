// G (I-245) End the server lease at exact observation or archival, independently of the client.
import { expect, test } from 'bun:test';
import { ada, bob } from '../test/helpers/brain';
import { liveRelease } from '../test/helpers/live-release';
const { activate, start, run: op, sql, signature } = liveRelease('claim-ends-at-merge');
const run = (name: string, input: object, user = ada) => op(name, input, user);
/** An intent in working, claimed by Ada for an hour, as a cloud worker holds it. */
async function held(title: string) {
	const i = await run('intent.create', { title, state: 'working' });
	const { claim } = await run('intent.claim', { intent: i.id, lease_s: 3600 });
	return { id: i.id as string, token: claim.token as number };
}

test('only observation ends the claim, even with an hour left', async () => {
	await activate();
	const job = await start('c');
	const intent = job.id;
	const {
		claim: { token }
	} = await run('intent.claim', { intent, lease_s: 3600 });
	const held = async () => expect((await run('intent.get', { intent })).claim?.token).toBe(token);
	await job.finish();
	await held();
	await job.attest();
	await op('release.sign', await signature());
	await expect(job.observe('f'.repeat(40))).rejects.toThrow('unexpected deployment');
	await held();
	await job.observe();
	expect(await run('intent.get', { intent })).toMatchObject({ claim: null, phase: 'live' });
	expect(await sql('select holder from claim where intent_id=$1', [intent])).toEqual([
		{ holder: null }
	]);
	expect(
		await sql(
			'select snapshot::text from delivery.release where snapshot=$1 and receipt is not null and observed is not null',
			[job.snapshot]
		)
	).toEqual([{ snapshot: job.snapshot }]);
	await expect(run('intent.heartbeat', { intent, token })).rejects.toThrow('not_claimable: live');
	await expect(run('intent.claim', { intent }, bob)).rejects.toThrow('not_claimable: live');
	await run('trace.append', { intent, kind: 'note', title: 'Observed' }, bob);
	await run('intent.update', { intent, goal: 'Bob notes the release' }, bob);
	const after = await run('intent.get', { intent });
	expect(after.trace[0].title).toBe('Observed');
	expect(after.claim).toBeNull();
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

test('a historical hand-back to working starts free: the next session claims at once', async () => {
	const i = await held('Red on next');
	await sql(`UPDATE intent SET state = 'merged' WHERE id = $1`, [i.id]);
	// Even a claim that survived a move made before this rule is neither renewed nor fences.
	await run('trace.append', { intent: i.id, kind: 'note', title: 'Late note by the old holder' });
	await expect(run('intent.heartbeat', { intent: i.id, token: i.token })).rejects.toThrow(
		'not_claimable: merged'
	);
	await run('intent.move', { intent: i.id, state: 'working', why: 'red on next' }, bob);
	const { claim } = await run('intent.claim', { intent: i.id }, bob);
	expect(claim.token).toBeGreaterThan(i.token);
});
