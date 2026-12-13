import { failureSites, metricValue } from '../scripts/gate-results';
import { expect, test } from 'bun:test';
import { fixtureGit } from './helpers/git';
import { scannerTree } from './helpers/scanner-tree';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { collect, testFile } from '../delivery/verify';
import { bind, sourceHash } from '../api/gates/snapshot';

test('a failed or missing metric cannot pass as a genuine zero', async () => {
	for (const [index, program] of [
		'console.log(0)',
		'console.error("no reading")',
		'console.log(0);process.exit(1)',
		'console.log(42);console.log(0)',
		'console.log(-1)',
		'console.log(9007199254740992)',
		'console.log("0.00000000000000000000000000001")'
	].entries()) {
		const ws = mkdtempSync(join(tmpdir(), 'maia-measure-'));
		try {
			const bytes = Buffer.from(program);
			const source = sourceHash(bytes);
			const check = bind(
				{ source, runner: 'metric', rule: '== 0', baseline: null, tolerance: 0 },
				'measure.ts'
			);
			writeFileSync(join(ws, check.path), bytes);
			const run = () => collect(ws, { checks: [check] }, 1);
			if (index === 0) expect(await run()).toEqual([{ key: check.key, value: 0 }]);
			else await expect(run()).rejects.toThrow('Incomplete measurements ["measure.ts"]');
		} finally {
			rmSync(ws, { recursive: true, force: true });
		}
	}
});
test('a red file is isolated and substituted source is rejected', async () => {
	const ws = mkdtempSync(join(tmpdir(), 'maia-suites-'));
	try {
		const checks = [1, 1, 2].map((n, i) => {
			const bytes = Buffer.from(
				"import {test,expect} from 'bun:test';test('t',()=>expect(1).toBe(" + n + '));'
			);
			const source = sourceHash(bytes);
			writeFileSync(join(ws, 'case' + i + '.test.ts'), bytes);
			return testFile(source, 'case' + i + '.test.ts');
		});
		const run = () => collect(ws, { checks }, 1);
		const results = new Map((await run()).map((r) => [r.key, r.value]));
		expect(checks.map((g) => results.get(g.key))).toEqual([1, 1, 0]);
		writeFileSync(join(ws, 'case2.test.ts'), '');
		await expect(run()).rejects.toThrow('Source mismatch');
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});
test('local preview refuses missing proof before measurement', async () => {
	const { checkGates } = await import('../scripts/gates-changed');
	const ws = mkdtempSync(join(tmpdir(), 'maia-proof-'));
	try {
		const proof = bind(
			{ source: 'a'.repeat(64), runner: 'proof', rule: '== 1', baseline: null, tolerance: 0 },
			'lean/Missing.lean'
		);
		await expect(
			checkGates(ws, {
				intent: 'I-406',
				mapping: [{ ...proof, name: 'G-413', original: 'b'.repeat(64) }]
			})
		).rejects.toThrow('Missing source');
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});

test('identical assignment executes twice and missing fresh evidence fails closed', async () => {
	const ws = mkdtempSync(join(tmpdir(), 'maia-repeat-'));
	try {
		const bytes = Buffer.from(
			"const p='ran'; console.log((await Bun.file(p).exists()) ? 2 : 1); await Bun.write(p,'yes');"
		);
		const source = sourceHash(bytes);
		const check = bind(
			{ source, runner: 'metric', rule: '== 1', baseline: null, tolerance: 0 },
			'measure.ts'
		);
		writeFileSync(join(ws, check.path), bytes);
		const run = () => collect(ws, { checks: [check] }, 1);
		expect(await run()).toEqual([{ key: check.key, value: 1 }]);
		expect(await run()).toEqual([{ key: check.key, value: 2 }]);
		writeFileSync(join(ws, 'measure.ts'), 'console.log(1)');
		await expect(run()).rejects.toThrow('Source mismatch');
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});

test('fractional metrics preserve the measured rate', () => {
	expect(metricValue(0, '0.933\n')).toBe(0.933);
});

test('failure diagnostics emit only unique file coordinates from the assigned test', () => {
	expect(
		failureSites(
			'test/a.ts',
			'::warning::secret at /tmp/test/a.ts:31:5\n at test/a.ts:31:5\n at test/b.ts:1:3\ntest/a.ts:4:2'
		)
	).toEqual(['31:5', '4:2']);
});

test('full local preview runs discovered suites, explicit gate filters stay diagnostic', async () => {
	const { checkGates } = await import('../scripts/gates-changed');
	const ws = mkdtempSync(join(tmpdir(), 'maia-full-preview-'));
	try {
		const git = fixtureGit(ws);
		git('init', '-q');
		for (const f of scannerTree) {
			mkdirSync(dirname(join(ws, f)), { recursive: true });
			writeFileSync(join(ws, f), '');
		}
		const make = (name: string, value: boolean) => {
			const bytes = Buffer.from(
				`import {test, expect} from 'bun:test';test('works',()=>expect(${value}).toBe(true));`
			);
			writeFileSync(join(ws, name), bytes);
			return testFile(sourceHash(bytes), name);
		};
		const required = make('test/ok.test.ts', true);
		const extra = make('test/extra.test.ts', false);
		git('add', '-f', '.');
		git('commit', '-qm', 'preview');
		const head = git('rev-parse', 'HEAD');
		const preview = {
			intent: 'I-1',
			mapping: [{ ...required, name: 'G-1', original: required.definition }]
		};
		expect(await checkGates(ws, preview, undefined, head)).toMatchObject([
			{ name: 'G-1', status: 'pass' },
			{ name: extra.key, status: 'fail' }
		]);
		expect(await checkGates(ws, preview, new Set(['G-1']), head)).toHaveLength(1);
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});
