import { expect, test } from 'bun:test';
import { recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';
const app = recordingForge({ openPr: async ({ draft }) => (draft ? 871 : 872) });
const { run, sql, actors } = useLocal('manual-pipeline', {
	forge: app.forge,
	env: { MAIA_CLOUD_WORKER_FIRE_TOKEN: 'unused-test-value' }
});
test('assignment records a decision, leaves claiming explicit and respects the lease through handoff', async () => {
	const { id: intent } = await run('intent.create', { title: 'Manual assignment' });
	const get = () => run('intent.get', { intent });
	await run('intent.delegate', { intent, to: 'claude', note: 'Review manually' });
	expect(await get()).toMatchObject({ delegate_to: 'claude', claim: null });
	expect((await get()).trace[0]).toMatchObject({
		kind: 'decided',
		title: 'Delegated to claude',
		description: 'Review manually'
	});
	const { claim } = await run('intent.claim', { intent }, actors.agent);
	const held = await get();
	for (const to of ['claude', null])
		await expect(run('intent.delegate', { intent, to })).rejects.toThrow('claimed');
	expect(await get()).toMatchObject({ delegate_to: 'claude', trace: held.trace });
	await expect(run('intent.claim', { intent })).rejects.toThrow('claimed');
	await run('intent.release', { intent, token: claim.token }, actors.agent);
	const next = await run('intent.claim', { intent });
	expect(next.claim.token).toBeGreaterThan(claim.token);
	await expect(
		run('intent.heartbeat', { intent, token: claim.token }, actors.agent)
	).rejects.toThrow('not_holder');
	await run('intent.delegate', { intent, to: null });
	expect(await get()).toMatchObject({ delegate_to: null, claim: { token: next.claim.token } });
	expect((await get()).trace[0].title).toBe('Delegation withdrawn');
	await run('intent.release', { intent, token: next.claim.token });
	await run('intent.move', { intent, state: 'archived' });
	await expect(run('intent.delegate', { intent, to: 'claude' })).rejects.toThrow('not_delegable');
	expect(await sql('select key from actor_message where key=$1', [intent])).toEqual([]);
	expect(await sql('select key from forge_outbox')).toEqual([]);
});

test('a stale release cannot clear a new lease and a failed trace rolls back the release', async () => {
	const { id: intent } = await run('intent.create', { title: 'Fenced release' });
	const owner = actors.agent;
	const { claim: old } = await run('intent.claim', { intent }, owner);
	await sql("update claim set expires_at=now()-interval '1 minute' where intent_id=$1", [intent]);
	const { claim: fresh } = await run('intent.claim', { intent }, owner);
	expect(fresh.token).toBeGreaterThan(old.token);
	const release = (token: number) => run('intent.release', { intent, token }, owner);
	const check = async () =>
		expect(await sql('select holder,token::int from claim where intent_id=$1', [intent])).toEqual([
			{ holder: owner.session, token: fresh.token }
		]);
	await expect(release(old.token)).rejects.toThrow('not_holder');
	await expect(run('intent.release', { intent, token: fresh.token })).rejects.toThrow('not_holder');
	await check();
	await sql(
		"alter table trace add constraint block_release check (title not like 'Released by %') not valid"
	);
	try {
		await expect(release(fresh.token)).rejects.toThrow('block_release');
		await check();
	} finally {
		await sql('alter table trace drop constraint block_release');
	}
	const race = await Promise.allSettled([release(fresh.token), release(fresh.token)]);
	expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
	expect(race.find((r) => r.status === 'rejected')?.reason.message).toBe('not_holder');
});

test('only a non-draft App PR consumes an assignment, exactly once', async () => {
	for (const draft of [true, false]) {
		const { id: intent } = await run('intent.create', {
			title: 'Link assignment',
			state: 'working'
		});
		const get = () => run('intent.get', { intent });
		await run('intent.delegate', { intent, to: 'claude' });
		await run('intent.claim', { intent });
		const { name, delegated_at } = await get();
		await run('intent.update', { intent, branch: `codex/link-${name}` });
		const title = `Link assignment (${name})`;
		const post = async (body: string) => {
			expect((await run('intent.pr', { intent, title, body, draft })).sent).toBe('sent');
		};
		await post('Open');
		const linked = await get();
		expect(linked).toMatchObject({
			pr_number: draft ? 871 : 872,
			delegate_to: draft ? 'claude' : null,
			delegated_at: draft ? delegated_at : null
		});
		const cleared = linked.trace.filter((t: { title: string }) =>
			t.title.startsWith('Delegation cleared')
		);
		expect(cleared).toEqual(
			draft
				? []
				: [expect.objectContaining({ kind: 'note', title: 'Delegation cleared: PR #872 opened' })]
		);
		await post('Update');
		expect((await get()).trace).toEqual(linked.trace);
		if (draft) {
			await sql("insert into delivery.change(intent,head,review,state) values($1,$2,$3,'ready')", [
				intent,
				'a'.repeat(40),
				'b'.repeat(64)
			]);
			await expect(run('intent.delegate', { intent, to: null })).rejects.toThrow('revision_pinned');
			expect(await get()).toMatchObject({
				delegate_to: 'claude',
				delegated_at,
				trace: linked.trace
			});
		}
	}
});
