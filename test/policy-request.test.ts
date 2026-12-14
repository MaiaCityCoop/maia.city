// I-453: live has the trusted job stage a policy. It is pinned to main and signs nothing.
import { expect, test } from 'bun:test';
import type { DeliveryStep } from '../api/forge';
import { activeGate } from './helpers/active-gate';
import { gateDef, recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';
const main = 'e'.repeat(40),
	verified = 'a'.repeat(40);
const started: DeliveryStep[] = [];
const forge = {
	...recordingForge().forge,
	history: async () => [main, 'f'.repeat(40)],
	start: async (step: DeliveryStep) => String(7000 + started.push(step))
};
const { sql, ctx, run, actors } = useLocal('policy-request', { forge });

test('a policy is staged on request, once per job, and nothing is signed', async () => {
	const { id } = await run('intent.create', { title: 'Change a gate' });
	const gate = await activeGate(actors.admin, gateDef('gates/kept.test.ts'));
	await expect(run('policy.request', { intent: id })).rejects.toThrow('not_ready');
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { register } = await import('../api/ops/snapshot');
	const signed = await policyPlan(ctx, id);
	await register(ctx.db.pool, signed);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		verified,
		signed.policy,
		'b'.repeat(40)
	]);
	// I-467: an intent's check changes travel with its release, never with the tool.
	const own = await run('gate.define', gateDef('gates/own.test.ts', { intent: id }));
	await expect(run('policy.request', { intent: id })).rejects.toThrow('tool_alone');
	await run('gate.withdraw', { id: own.id, intent: id });

	const { step, queued } = await run('policy.request', { intent: id });
	expect(queued).toBe(true);
	const { drain } = await import('../api/ops/forge-outbox');
	await drain(ctx);
	const [{ name }] = await sql("select 'I-'||seq as name from intent where id=$1", [id]);
	const { policy } = signed;
	expect(started).toEqual([
		{ operation: 'policy', runner: main, base: verified, review: name, policy }
	]);
	expect(await run('policy.request', { intent: id })).toEqual({ step, queued: false });
	await expect(run('policy.request', { intent: id }, actors.traveler)).rejects.toThrow();
	expect(await sql('select id from delivery.policy_request')).toEqual([]);
	expect(await sql('select policy from delivery.stream')).toEqual([{ policy: signed.policy }]);
	expect((await run('gate.get', { id: gate.id })).state).toBe('active');
});
