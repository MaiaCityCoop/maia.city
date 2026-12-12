import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collect, testFile } from '../delivery/verify';
import { bind, sourceHash } from '../api/gates/snapshot';

test('a failed or missing metric cannot pass as a genuine zero', async () => {
	for (const [index, program] of [
		'console.log(0)',
		'console.error("no reading")',
		'console.log(0);process.exit(1)'
	].entries()) {
		const ws = mkdtempSync(join(tmpdir(), 'maia-measure-'));
		try {
			const bytes = Buffer.from(program);
			const source = sourceHash(bytes);
			const check = bind(
				{ source, runner: 'metric', rule: '== 0', baseline: null, tolerance: 0 },
				'measure.ts'
			);
			const run = () =>
				collect(ws, { checks: [check], sources: { [source]: bytes.toString('base64') } }, 1);
			if (index === 0) expect(await run()).toEqual([{ key: check.key, value: 0 }]);
			else await expect(run()).rejects.toThrow();
		} finally {
			rmSync(ws, { recursive: true, force: true });
		}
	}
});
test('a red file is isolated and substituted source is rejected', async () => {
	const ws = mkdtempSync(join(tmpdir(), 'maia-suites-'));
	try {
		const sources: Record<string, string> = {};
		const checks = [1, 1, 2].map((n, i) => {
			const bytes = Buffer.from(
				"import {test,expect} from 'bun:test';test('t',()=>expect(1).toBe(" + n + '));'
			);
			const source = sourceHash(bytes);
			sources[source] = bytes.toString('base64');
			return testFile(source, 'case' + i + '.test.ts');
		});
		const run = () => collect(ws, { checks, sources }, 1);
		const results = new Map((await run()).map((r) => [r.key, r.value]));
		expect(checks.map((g) => results.get(g.key))).toEqual([1, 1, 0]);
		writeFileSync(join(ws, 'case2.test.ts'), '');
		await expect(run()).rejects.toThrow('Source mismatch');
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});
test('a proof without a source is explicitly unmeasured in a local preview', async () => {
	const { checkGates, summary } = await import('../scripts/gates-changed');
	const ws = mkdtempSync(join(tmpdir(), 'maia-proof-'));
	const preview = {
		intent: 'I-406',
		columns: ['name', 'runner', 'path', 'rule', 'source'],
		gates: [['G-413', 'proof', 'lean/Missing.lean', '== 1', '123456789abc']]
	};
	const checked = await checkGates(ws, [preview]);
	expect(checked).toMatchObject([{ name: 'G-413', status: 'unsourced' }]);
	expect(summary(checked, preview.intent).at(-1)).toContain('1 not measured');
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
		const run = () =>
			collect(ws, { checks: [check], sources: { [source]: bytes.toString('base64') } }, 1);
		expect(await run()).toEqual([{ key: check.key, value: 1 }]);
		expect(await run()).toEqual([{ key: check.key, value: 2 }]);
		writeFileSync(join(ws, 'measure.ts'), 'console.log(1)');
		await expect(run()).rejects.toThrow('Source mismatch');
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});
