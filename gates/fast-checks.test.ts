// I-96: checks run in parallel. Snapshot dispatch has one adapter.
import { expect, test } from 'bun:test';

import { target, audience } from '../api/ops/snapshot';
import { existsSync, readFileSync } from 'node:fs';

const yaml = (p: string) => Bun.YAML.parse(readFileSync(p, 'utf8')) as any;

test('snapshot measurement and CI depend on every mandatory job and time out without blocking the queue', () => {
	const wf = yaml('.github/workflows/verify-snapshot.yml');
	expect(wf.jobs.measure.needs).toBe('plan');
	expect(wf.jobs.report.needs).toEqual(['measure', 'quality']);
	expect(wf.jobs.quality.with.candidate).toBe('${{ inputs.candidate }}');
	expect(
		wf.jobs.report.steps.find((s: { uses?: string }) =>
			s.uses?.startsWith('actions/download-artifact')
		).with['artifact-ids']
	).toBe('${{ needs.measure.outputs.evidence }}');
	const ci = yaml('.github/workflows/ci.yml');
	expect(Object.keys(ci.on)).toContain('merge_group');
	expect(ci.on.workflow_call.inputs.candidate).toEqual({ type: 'string', required: true });
	for (const job of [ci.jobs.lanes, ci.jobs.proofs, ci.jobs.e2e]) {
		expect(job.steps[0].with).toEqual({
			ref: '${{ inputs.candidate || github.sha }}',
			'persist-credentials': false
		});
	}
	expect(ci.jobs.report).toBeUndefined();
	for (const job of Object.values(ci.jobs) as {
		permissions?: object;
		'timeout-minutes': number;
	}[]) {
		expect(job.permissions).not.toEqual('write-all');
		expect(job.permissions ?? {}).not.toHaveProperty('id-token', 'write');
		expect(job['timeout-minutes']).toBeLessThanOrEqual(30);
	}
	const step = ci.jobs.e2e.steps.find((s: { run?: string }) => s.run?.includes('test:e2e'));
	expect(step?.['timeout-minutes']).toBeLessThanOrEqual(15);
	const { jobs } = yaml('.github/workflows/ci.yml');
	expect(jobs.e2e.needs).toBeUndefined();
	// I-209: the Lean proofs and their differential test run in their own job, beside the lanes.
	expect(jobs.proofs.needs).toBeUndefined();
	expect(jobs.ci.needs).toEqual(['lanes', 'e2e', 'proofs']);
	expect(jobs.ci.if).toBe('always()');
	expect(jobs.ci.steps[0].run).toContain('success');
});

test('only the immutable verification workflow can be dispatched through the outbox', () => {
	expect(existsSync('.github/workflows/promote.yml')).toBe(false);
	const wf = yaml('.github/workflows/verify-snapshot.yml');
	expect(Object.keys(wf.on)).toEqual(['workflow_dispatch']);
	const inputs = wf.on.workflow_dispatch.inputs;
	const plan = target.parse({ snapshot: '1', candidate: 'a'.repeat(40), manifest: 'b'.repeat(64) });
	expect(Object.keys(inputs).sort()).toEqual(Object.keys(plan).sort());
	for (const key of Object.keys(plan) as (keyof typeof plan)[]) {
		expect(inputs[key]).toEqual({ type: 'string', required: true });
		expect(target.safeParse({ ...plan, [key]: undefined }).success).toBe(false);
		expect(target.safeParse({ ...plan, [key]: 'main' }).success).toBe(false);
		const changed = target.parse({
			...plan,
			[key]: key === 'snapshot' ? '2' : 'c'.repeat(plan[key].length)
		});
		expect(audience(changed)).not.toBe(audience(plan));
	}
	expect(target.safeParse({ ...plan, branch: 'main' }).success).toBe(false);
	expect(readFileSync('api/outbox/github.ts', 'utf8')).toContain(
		'dispatchSnapshot(ctx.db.pool, w.snapshot, f.dispatch)'
	);
	expect(readFileSync('api/ops/release.ts', 'utf8')).not.toMatch(/forge-outbox|promote/);
});
