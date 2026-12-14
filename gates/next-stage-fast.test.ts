import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { bind, plan, verdicts } from '../api/gates/snapshot';
import { neededJobs, succeeded } from '../delivery/wait';

test('the snapshot verifies identical obligations once and requires fresh measurements for changed sources', () => {
	const gate = (source: string) =>
		bind(
			{ runner: 'test', source: source.repeat(64), rule: '== 1', baseline: null, tolerance: 0 },
			'gates/example.test.ts'
		);
	const prior = gate('a'),
		changed = gate('b');
	const same = plan([prior], [prior]);
	expect(same.candidate).toEqual([]);
	const next = plan([prior], [changed]);
	expect(next.candidate).toEqual([changed]);
	const readings = [{ key: prior.key, value: 1 }];
	const verify = () => verdicts(next, readings, '1', 'c'.repeat(64), 'd'.repeat(64));
	expect(verify).toThrow('measurement set');
	readings.push({ key: changed.key, value: 1 });
	expect(verify().results).toEqual({ [prior.key]: true, [changed.key]: true });
});
test('the observer consumes the verifier artifact, reruns environment checks and never rebuilds', () => {
	const stage = readFileSync('.github/workflows/stage-snapshot.yml', 'utf8');
	expect(stage).toContain('run-id: ${{ inputs.verifier }}');
	expect(stage).toContain('name: snapshot-evidence');
	// It starts beside the contract, and checks nothing before that contract and the deployment
	// succeeded in this same run.
	const wait = stage.indexOf('runner/delivery/wait.ts run');
	expect(wait).toBeGreaterThan(stage.indexOf('runner/scripts/provenance.ts'));
	expect(wait).toBeLessThan(stage.indexOf('runner/scripts/check-auth.ts'));
	const run = 'MaiaCityCoop/maia.city/.github/workflows/delivery.yml@refs/heads/main';
	const needed = neededJobs(run, false);
	expect(needed).toEqual(['next', 'observe / contract / contract']);
	const ended = (contract: string) =>
		succeeded(
			needed.map((name) => ({
				name,
				status: 'completed',
				conclusion: name === 'next' ? 'success' : contract,
				head_sha: 'a',
				run_attempt: 1
			})),
			needed,
			'a'
		);
	expect(ended('success')).toBe(true);
	for (const other of ['failure', 'skipped', 'cancelled', 'timed_out'])
		expect(() => ended(other)).toThrow('contract');
	expect(stage).toContain('runner/scripts/check-auth.ts');
	expect(stage).not.toMatch(/runner\.ts measure|bun run build/);
	const contract = readFileSync('.github/workflows/neon-contract.yml', 'utf8');
	expect(contract).toContain('environment: next');
	expect(contract).toContain('CONTRACT_TARGET=neon');
	expect(contract).toContain('test test/contract.test.ts');
	expect(contract).toContain('object-storage');
});
