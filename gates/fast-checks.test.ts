// I-96: checks run in parallel. Snapshot dispatch has one adapter.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { existsSync, readFileSync } from 'node:fs';

useLocal('fast');

const yaml = (p: string) => Bun.YAML.parse(readFileSync(p, 'utf8')) as any;

test('many sources and reports travel in one call each', async () => {
	const ops: any = await import('../api/ops');
	const { activeGate } = await import('../test/helpers/active-gate');
	const admin = { id: 'u-f', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
	const gate = (title: string) =>
		activeGate(admin, {
			title,
			runner: 'test',
			spec: { path: 'gates/x.test.ts' },
			rule: '== 1',
			strength: 'tested',
			scope: 'global',
			source: { base64: Buffer.from(title).toString('base64') }
		});
	const gates = [await gate('one'), await gate('two')];
	const claims = {
		sha: 'a'.repeat(40),
		ref: 'refs/heads/main',
		pr: null,
		event: 'push',
		runId: '1'
	};
	const ci = (name: string, input: object): any => ops.runCiOp(name, input, claims);

	const plan = await ci('gate.plan', {});
	const hashes = plan.gates.map((g: any) => g.source_hash);
	expect(Object.keys((await ci('gate.sources', { hashes })).sources).sort()).toEqual(hashes.sort());
	const report = (g: any) => ({ gate_id: g.id, def_hash: g.def_hash, value: 1 });
	const { results } = await ci('gate.reports', {
		reports: [report(gates[0]), { ...report(gates[1]), def_hash: 'f'.repeat(64) }]
	});
	expect(results[0].verdict.pass).toBe(true);
	expect(results[1].error).toContain('stale_def');

	const runner = readFileSync('scripts/gate-runner.ts', 'utf8');
	expect(runner).toContain("'gate.sources'");
	expect(runner).toContain("'gate.reports'");
});

test('measuring is split, e2e and the proofs run beside the lanes, and ci requires all', () => {
	const runner = yaml('.github/workflows/gate-runner.yml').jobs.measure;
	expect(runner.strategy.matrix.shard).toEqual([1, 2]);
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
	expect(Object.keys(wf.on.workflow_dispatch.inputs).sort()).toEqual([
		'candidate',
		'manifest',
		'snapshot'
	]);
	expect(readFileSync('api/outbox/github.ts', 'utf8')).toContain(
		'dispatchSnapshot(ctx.db.pool, w.snapshot, f.dispatch)'
	);
	expect(readFileSync('api/ops/release.ts', 'utf8')).not.toMatch(/forge-outbox|promote/);
});
