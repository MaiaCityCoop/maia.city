import { expectOnlyVerifiers } from '../test/helpers/forge-effects';
import { seedVerdict, historicalPR } from '../test/helpers/historical';
import { expect, test } from 'bun:test';

import { activate } from '../test/helpers/snapshot';
import { seedGateChanges } from '../test/helpers/active-gate';
import { b64, gateDef, recordingForge } from '../test/helpers/fixtures';
import { actors, useLocal } from '../test/helpers/local';

const recorder = recordingForge();
const { run, ctx, sql } = useLocal('gate-ownversion', { as: actors.agent, forge: recorder.forge });

const version = (intent: string, text: string, id?: string) =>
	run('gate.define', {
		id,
		intent,
		...gateDef('gates/own-952.test.ts', { source: { base64: b64(text) } })
	}) as Promise<{ id: string; def_hash: string }>;
test('only the set covering the active version admits it, and a change travels as its own version, even with historical greens for both', async () => {
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { register } = await import('../api/ops/snapshot');
	const { assertPolicyCoverage } = await import('../api/ops/admission');
	const { id } = await run('intent.create', { title: 'Own version', state: 'working' });
	await run('intent.update', { intent: id, pr_number: 952 });
	const gate = await version(id, '// v1');
	const green = (def_hash: string, sha: string) =>
		seedVerdict(
			ctx,
			{ gate_id: gate.id, def_hash, value: 1 },
			historicalPR(952, sha.repeat(40), `run-${sha}`)
		);
	await green(gate.def_hash, '8');
	const coverage = () => assertPolicyCoverage(ctx, id);
	const blocked = () => expect(coverage()).rejects.toThrow('policy_review_required');
	const v1 = await policyPlan(ctx, id);
	await register(ctx.db.pool, v1);
	await activate(sql, v1.policy);
	await blocked();
	await seedGateChanges(actors.agent, id);
	await coverage();
	// I-467: a pending version is admitted with its intent and judged as itself, never as v1.
	const next = await version(id, '// v2', gate.id);
	await coverage();
	await green(next.def_hash, '7');
	const v2 = await policyPlan(ctx, id);
	expect(v2.required).not.toEqual(v1.required);
	expect(v2.versions.map((v) => v.def_hash)).toEqual([next.def_hash]);
	expect((await run('gate.get', { id: gate.id })).def_hash).toBe(gate.def_hash);
	await register(ctx.db.pool, v2);
	await seedGateChanges(actors.agent, id);
	await blocked();
	await sql('update delivery.stream set policy=$1', [v2.policy]);
	await coverage();
	await version(id, '// v3', gate.id);
	await coverage();
	await run('gate.withdraw', { id: gate.id, intent: id });
	await coverage();
	await expectOnlyVerifiers(sql, recorder);
});
