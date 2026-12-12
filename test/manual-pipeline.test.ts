import { expect, test } from 'bun:test';
import { useLocal } from './helpers/local';
const { run, sql, actors } = useLocal('manual-pipeline', {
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
