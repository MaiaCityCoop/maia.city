// A candidate can only produce evidence in a sandbox without an identity token.
import { expect, test } from 'bun:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { scannerTree } from '../test/helpers/scanner-tree';
import { checkout } from '../delivery/checkout';
import { dirname, join, resolve } from 'node:path';

/** A PATH holding bun and nothing else: no sudo, so the sandbox cannot be set up. */
function bunOnly() {
	const bin = mkdtempSync(join(tmpdir(), 'maia-nosudo-'));
	symlinkSync(process.execPath, join(bin, 'bun'));
	return bin;
}

test('a sandbox that cannot be had is an error, never a run without it', () => {
	const bin = bunOnly();
	const ws = mkdtempSync(join(tmpdir(), 'maia-ws-'));
	try {
		const code = `
			const s = await import(${JSON.stringify(resolve('scripts/gate-sandbox.ts'))});
			let threw = false;
			try { s.enterSandbox(${JSON.stringify(ws)}, ${JSON.stringify(join(ws, 'out'))}); }
			catch { threw = true; }
			console.log(JSON.stringify({ threw, on: s.sandboxOn() }));
		`;
		const r = spawnSync(join(bin, 'bun'), ['-e', code], {
			env: { PATH: bin, HOME: ws, MAIA_GATE_SANDBOX: '1' },
			timeout: 30_000
		});
		const last = String(r.stdout).trim().split('\n').at(-1) ?? '';
		expect({ said: last, err: String(r.stderr).slice(-500) }).toMatchObject({
			said: JSON.stringify({ threw: true, on: true })
		});
	} finally {
		rmSync(bin, { recursive: true, force: true });
		rmSync(ws, { recursive: true, force: true });
	}
});

test('the measuring job exits 1 and runs no gate when the sandbox is unavailable', () => {
	const bin = bunOnly();
	const root = mkdtempSync(join(tmpdir(), 'maia-measure-'));
	const ws = join(root, 'ws');
	const marker = join(root, 'ran');
	try {
		for (const entry of [...scannerTree, 'gates/planted.test.ts']) {
			const file = join(ws, entry);
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(
				file,
				entry.endsWith('.test.ts')
					? `require('node:fs').writeFileSync(${JSON.stringify(marker)},'x');`
					: ''
			);
		}
		const git = (...args: string[]) =>
			execFileSync('git', args, { cwd: ws, encoding: 'utf8' }).trim();
		git('init', '-q');
		git('add', '-f', '.');
		git(
			'-c',
			'user.name=Local',
			'-c',
			'user.email=local@example.test',
			'-c',
			'commit.gpgsign=false',
			'commit',
			'-qm',
			'sandbox control'
		);
		const candidate = git('rev-parse', 'HEAD');
		const checks = checkout(ws, candidate);
		expect(checks.map((g) => g.path)).toEqual(['gates/planted.test.ts']);
		writeFileSync(join(root, 'checks.json'), JSON.stringify({ checks, sources: {} }));
		symlinkSync(Bun.which('git')!, join(bin, 'git'));
		const r = spawnSync(
			join(bin, 'bun'),
			['--no-env-file', resolve('delivery/runner.ts'), 'measure'],
			{
				cwd: root,
				env: {
					PATH: bin,
					HOME: root,
					MAIA_GATE_SANDBOX: '1',
					SNAPSHOT: '1',
					CANDIDATE: candidate,
					MANIFEST: 'a'.repeat(64)
				},
				timeout: 60000
			}
		);
		expect(String(r.stderr)).toContain('I-380 the gate sandbox is unavailable');
		expect(r.status).toBe(1);
		expect(existsSync(marker)).toBe(false);
		for (const path of ['readings.json', 'release.tar'])
			expect(existsSync(join(root, 'evidence', path))).toBe(false);
	} finally {
		rmSync(bin, { recursive: true, force: true });
		rmSync(root, { recursive: true, force: true });
	}
});

test('the measure phase refuses an identity token before reading an assignment', () => {
	const root = mkdtempSync(join(tmpdir(), 'maia-untrusted-'));
	try {
		const r = spawnSync(
			process.execPath,
			['--no-env-file', resolve('delivery/runner.ts'), 'measure'],
			{
				cwd: root,
				env: {
					SNAPSHOT: '1',
					CANDIDATE: 'a'.repeat(40),
					MANIFEST: '1'.repeat(64),
					MAIA_GATE_SANDBOX: '1',
					ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'synthetic'
				}
			}
		);
		expect(r.status).toBe(1);
		expect(String(r.stderr)).toContain('Measurement job has identity permissions');
		expect(existsSync(join(root, 'evidence'))).toBe(false);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
test('the only route to snapshot evidence is a successful sandbox with no identity token', async () => {
	const runner = await Bun.file('delivery/runner.ts').text();
	const sandbox = await Bun.file('scripts/gate-sandbox.ts').text();
	const steps = [
		'if (process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)',
		"if (!enterSandbox('ws', 'evidence')) throw",
		"if (!install('ws')) throw",
		"buildRelease('ws',",
		"await collect('ws',",
		"writeFileSync('evidence/readings.json'"
	].map((step) => runner.indexOf(step));
	expect(steps.every((n) => n > 0)).toBe(true);
	expect(steps).toEqual([...steps].sort((a, b) => a - b));
	expect(sandbox).not.toMatch(/\bon = false\b/);
});
