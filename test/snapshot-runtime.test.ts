import { expect, test } from 'bun:test';
import { fixtureGit } from './helpers/git';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digest, manifest, plan } from '../api/gates/snapshot';
import { snapshotInputs, verifyManifest } from '../delivery/runtime';
import { testFile } from '../delivery/verify';
import { LEAN } from '../scripts/lean';

const host = {
	runner: 'a'.repeat(40),
	bun: '1.4.4',
	lean: LEAN.sha256,
	platform: 'linux',
	arch: 'x64',
	image: 'ubuntu-24.04'
} as const;

test('the configured snapshot jobs match the runtime enforced before dependency installation', () => {
	const yaml = (file: string) => Bun.YAML.parse(readFileSync(file, 'utf8')) as any;
	const setup = yaml('.github/actions/snapshot-runner/action.yml').runs.steps.find(
		(step: { uses?: string }) => step.uses?.startsWith('oven-sh/setup-bun@')
	);
	expect(setup.with['bun-version']).toBe(host.bun);
	const jobs = yaml('.github/workflows/verify-snapshot.yml').jobs;
	for (const name of ['plan', 'measure', 'report']) expect(jobs[name]['runs-on']).toBe(host.image);
	const ci = yaml('.github/workflows/ci.yml').jobs;
	const delivery = yaml('.github/actions/delivery-setup/action.yml').runs.steps;
	const node = delivery.find((s: { uses?: string }) => s.uses?.startsWith('actions/setup-node@'));
	expect(node.with['node-version']).toBe('24');
	expect(ci.ci['runs-on']).toBe(host.image);
	for (const job of [ci.lanes, ci.proofs, ci.e2e]) {
		expect(job['runs-on']).toBe(host.image);
		const install = job.steps.findIndex((s: { run?: string }) => s.run?.startsWith('bun install'));
		expect(install).toBeGreaterThan(0);
		const beforeInstall = job.steps.slice(0, install);
		expect(beforeInstall).toContainEqual(setup);
		expect(beforeInstall).toContainEqual(node);
	}
	const code = readFileSync('delivery/runner.ts', 'utf8');
	const verify = code.indexOf("verifyManifest('ws'");
	expect(verify).toBeGreaterThan(code.indexOf("checkout('ws'"));
	expect(verify).toBeLessThan(code.indexOf("install('ws'"));
});

test('measurement rebuilds the published manifest from Git, checks, lockfile and runner identity', () => {
	const ws = mkdtempSync(join(tmpdir(), 'maia-runtime-'));
	const git = fixtureGit(ws);
	const commit = () => {
		git('add', '-f', '.');
		git('commit', '-qm', 'test');
	};
	try {
		git('init', '-q');
		const lock = join(ws, 'bun.lock');
		writeFileSync(lock, 'committed');
		commit();
		const a = testFile('a'.repeat(64), 'a.test.ts'),
			b = testFile('b'.repeat(64), 'b.test.ts');
		const inventory = [a, b];
		const input = { checks: inventory, protectedCount: 1 };
		const inputs = {
			...snapshotInputs(ws, host.runner),
			tree: digest('tree', git('rev-parse', 'HEAD^{tree}'))
		};
		const expected = manifest(plan([a], inventory), inputs);
		const verify = (assignment = input) =>
			verifyManifest(ws, expected, assignment, inventory, host);
		expect(verify).not.toThrow();
		const c = testFile('c'.repeat(64), 'c.test.ts');
		for (const required of [[a], [a, b]]) {
			const all = [...inventory, c];
			const p = plan(required, all);
			const fingerprint = manifest(p, inputs);
			const protectedCount = p.required.length;
			const check = (checks: typeof all) =>
				verifyManifest(ws, fingerprint, { checks, protectedCount }, all, host);
			expect(() => check([...p.protected, ...p.candidate])).not.toThrow();
			expect(() => check([...p.protected.reverse(), ...p.candidate.reverse()])).toThrow(
				'Unexpected verification assignment'
			);
		}
		// I-467: an old version the plan names is bound too. None may go missing, change or be added.
		const old = { ...testFile('d'.repeat(64), 'a.test.ts'), bytes: '' };
		const other = { ...testFile('e'.repeat(64), 'a.test.ts'), bytes: '' };
		const bound = manifest(plan([a], inventory, [old]), inputs);
		const asked = (o?: (typeof old)[], fingerprint = bound) =>
			verifyManifest(ws, fingerprint, { ...input, ...(o ? { old: o } : {}) }, inventory, host);
		expect(() => asked([old])).not.toThrow();
		for (const wrong of [undefined, [], [other], [old, other]])
			expect(() => asked(wrong)).toThrow('Snapshot manifest mismatch');
		expect(() => asked([old], expected)).toThrow('Snapshot manifest mismatch');
		expect(() => asked([old, old])).toThrow('Duplicate old version');
		for (const patch of [
			{ runner: 'b'.repeat(40) },
			{ bun: '1.4.3' },
			{ lean: 'f'.repeat(64) },
			{ platform: 'darwin' as const },
			{ arch: 'arm64' as const },
			{ image: 'ubuntu-22.04' }
		])
			expect(() => verifyManifest(ws, expected, input, inventory, { ...host, ...patch })).toThrow();
		for (const protectedCount of [0, 1.5, 2, 3, NaN])
			expect(() => verify({ ...input, protectedCount })).toThrow();
		for (const checks of [[a], [b, a], [a, b, b]])
			expect(() => verify({ ...input, checks })).toThrow();
		writeFileSync(lock, 'different');
		expect(verify).toThrow('Snapshot manifest mismatch');
		writeFileSync(lock, 'committed');
		writeFileSync(join(ws, 'helper.ts'), 'changed');
		commit();
		expect(verify).toThrow('Snapshot manifest mismatch');
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});
