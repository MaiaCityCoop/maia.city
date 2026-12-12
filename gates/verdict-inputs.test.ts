import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceHash } from '../api/gates/snapshot';
import { verifySources, testFile } from '../delivery/verify';

test('protected sources require exact bytes at their assigned mount and cannot replace candidate files', () => {
	const ws = mkdtempSync(join(tmpdir(), 'maia-verified-'));
	try {
		const bytes = Buffer.from('protected test');
		const source = sourceHash(bytes);
		const check = testFile(source, 'guard.test.ts');
		const verify = (bound = check) => verifySources(ws, { checks: [bound] });
		const file = join(ws, check.path);
		expect(() => verify()).toThrow('Missing source');
		// Even a full copy of the expected source sent by an obsolete caller cannot repair the tree.
		const legacy = { checks: [check], sources: { [source]: bytes.toString('base64') } };
		expect(() => verifySources(ws, legacy)).toThrow('Missing source');
		expect(existsSync(file)).toBe(false);
		writeFileSync(file, bytes);
		for (const path of [
			'../guard.test.ts',
			'./guard.test.ts',
			'/guard.test.ts',
			'a//guard.test.ts'
		])
			expect(() => verify(testFile(source, path))).toThrow('Invalid mount');
		for (const patch of [
			{ path: 'changed.test.ts' },
			{ mount: 'stale' },
			{ key: 'stale' },
			{ definition: 'stale' }
		])
			expect(() => verify({ ...check, ...patch })).toThrow('Invalid mount');
		expect(verify()).toEqual([
			{ key: check.key, runner: 'test', spec: { path: check.path, name: undefined } }
		]);
		expect(readFileSync(file)).toEqual(bytes);
		symlinkSync(file, join(ws, 'link.test.ts'));
		expect(() => verify(testFile(source, 'link.test.ts'))).toThrow('Source mismatch');
		symlinkSync(ws, join(ws, 'alias'));
		expect(() => verify(testFile(source, 'alias/guard.test.ts'))).toThrow('Source mismatch');
		expect(() => verify(testFile(source, 'alias/missing.test.ts'))).toThrow('Missing source');
		writeFileSync(file, 'candidate');
		expect(() => verify()).toThrow('Source mismatch');
		expect(readFileSync(file, 'utf8')).toBe('candidate');
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});

test('historical verdicts have no writer exception, and a missing input cannot count as zero', async () => {
	const { on } = await import('../test/helpers/measure');
	const tree = {
		'api/judge.ts': 'INSERT INTO verdict',
		'scripts/report.ts': 'update public.baseline',
		'delivery/promote.ts': 'delete from "public"."verdict"',
		'src/lib/example.svelte': 'truncate table baseline',
		'db/seed.sql': 'select 1'
	};
	const planted = on(tree, '../verdict-writers');
	expect(planted.count).toBe(4);
	for (const file of Object.keys(tree).slice(0, 4)) expect(planted.log).toContain(file);
	expect(() =>
		on({ ...tree, 'db/seed.sql': '' }, '../verdict-writers', (dir) =>
			rmSync(join(dir, 'db/seed.sql'))
		)
	).toThrow('did not return a count');
});
