// Many test gates in one process (scripts/gate-results.ts sharedCommand, suiteValue): a file passes
// only by its own complete, clean suite in the shared report, and the process's exit code says
// whether the report can be trusted at all. Real bun runs over throwaway files, no network.
import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readReport, sharedCommand, readSuites, testFiles } from '../scripts/gate-results';

const FILES: Record<string, string> = {
	'clean.test.ts': `import { expect, test } from 'bun:test';\ntest('a', () => expect(1).toBe(1));\n`,
	'nested-fail.test.ts': `import { describe, expect, test } from 'bun:test';\ntest('ok', () => expect(1).toBe(1));\ndescribe('inner', () => { test('bad', () => expect(1).toBe(2)); });\n`,
	'skipped.test.ts': `import { expect, test } from 'bun:test';\ntest('a', () => expect(1).toBe(1));\ntest.skip('b', () => {});\n`,
	'interrupted.test.ts': `import { test } from 'bun:test';\ntest('interrupt', () => process.kill(process.pid, 'SIGTERM'));\n`,
	'early-exit.test.ts': `import { test } from 'bun:test';\ntest('exit', () => process.exit(0));\n`,
	'empty.test.ts': `export {};\n`
};

function shared(names: string[]) {
	const ws = mkdtempSync(join(tmpdir(), 'maia-shared-'));
	for (const n of names) writeFileSync(join(ws, n), FILES[n] ?? '');
	const files = testFiles();
	const p = Bun.spawnSync(sharedCommand(names, files), {
		cwd: ws,
		env: { PATH: process.env.PATH ?? '', HOME: tmpdir() }
	});
	return { code: p.exitCode, signal: p.signalCode, report: readReport(files) };
}

test('a clean run: every file passes by its own suite, with its time', () => {
	const r = shared(['clean.test.ts']);
	expect(r.code).toBe(0);
	expect(suiteValue(r.report, 'clean.test.ts').value).toBe(1);
	expect(suiteValue(r.report, './clean.test.ts').value).toBe(1);
	expect(suiteValue(r.report, 'other.test.ts')).toEqual({ value: 0, ms: 0 });
});

test('a failure in a nested block fails its file, and the process says the run was not clean', () => {
	const r = shared(['clean.test.ts', 'nested-fail.test.ts']);
	expect(r.code).not.toBe(0);
	expect(suiteValue(r.report, 'nested-fail.test.ts').value).toBe(0);
});

test('a skipped test, a file with no test and a missing report pass nothing', () => {
	const r = shared(['clean.test.ts', 'skipped.test.ts', 'empty.test.ts']);
	expect(suiteValue(r.report, 'skipped.test.ts').value).toBe(0);
	expect(suiteValue(r.report, 'empty.test.ts').value).toBe(0);
	expect(suiteValue(null, 'clean.test.ts').value).toBe(0);
});

test('a name that only ends like another file is not taken for it', () => {
	const r = shared(['clean.test.ts']);
	expect(suiteValue(r.report, 'lean.test.ts').value).toBe(0);
});

function suiteValue(xml: string | null, path: string) {
	return readSuites(xml).get(path.replace(/^\.\//, '')) ?? { value: 0, ms: 0 };
}
test('duplicate suites never certify a file', () => {
	const r = shared(['clean.test.ts']);
	expect(suiteValue(String(r.report) + r.report, 'clean.test.ts').value).toBe(0);
});
test('neither SIGTERM nor exit zero before a report certifies a batch', () => {
	const interrupted = shared(['clean.test.ts', 'interrupted.test.ts']);
	expect(interrupted.signal).toBe('SIGTERM');
	expect(interrupted.report).toBeNull();
	const early = shared(['clean.test.ts', 'early-exit.test.ts']);
	expect(early.code).toBe(0);
	expect(early.report).toBeNull();
});

test('batch failures stay local and named tests run alone', async () => {
	const { batches, measureBatch } = await import('../scripts/gate-measure');
	const gate = (path: string, name?: string) => ({ runner: 'test' as const, spec: { path, name } });
	const jobs = batches(
		[...Array.from({ length: 65 }, (_, i) => gate(i + '.test.ts')), gate('a.test.ts', 'only')],
		2
	);
	expect(jobs.flat()).toHaveLength(66);
	expect(
		jobs.every((g) => g.length <= 16 && (g.length === 1 || g.every((x) => !x.spec.name)))
	).toBe(true);
	const ws = mkdtempSync(join(tmpdir(), 'maia-group-'));
	try {
		for (const path of [
			'nested-fail.test.ts',
			'skipped.test.ts',
			'interrupted.test.ts',
			'early-exit.test.ts'
		]) {
			const group = [gate('clean.test.ts'), gate(path)];
			for (const { spec } of group) writeFileSync(join(ws, spec.path), FILES[spec.path]);
			const r = await measureBatch(ws, group, 0);
			expect(
				group.map((g) => r.get(g)?.value),
				path
			).toEqual([1, 0]);
		}
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});
