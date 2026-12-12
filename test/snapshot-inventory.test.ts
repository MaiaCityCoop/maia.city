import { expect, test } from 'bun:test';
import { suite } from '../delivery/checkout';
import { collect, testFile } from '../delivery/verify';
import { sourceHash } from '../api/gates/snapshot';

test('Bun discovers full files anywhere and a move only changes their placement', () => {
	const bytes = Buffer.from("import {test} from 'bun:test';test('works',()=>{})");
	const hash = sourceHash(bytes);
	const first = testFile(hash, 'test/first.test.ts');
	for (const path of [
		'app.test.ts',
		'modules/ui/button_spec.tsx',
		'tools/job.spec.cjs',
		'e2e/other.test.mjs',
		'src/one_test.cts',
		'nested/two.spec.mts',
		'api/check.test.jsx',
		'gates/next_test.js'
	]) {
		expect(suite(path, bytes)).toBe('bun');
		const moved = testFile(hash, path);
		expect(moved.definition).toBe(first.definition);
		expect(moved.key).not.toBe(first.key);
	}
	expect(suite('src/contest.ts', bytes)).toBeNull();
});

test('only runtime Playwright imports can route a test to the separate browser job', () => {
	const path = 'e2e/sample.spec.ts';
	const browser = "import {test} from '@playwright/test'; test('one',()=>{});";
	expect(suite(path, Buffer.from(browser))).toBe('playwright');
	expect(suite(path, Buffer.from('// ' + browser))).toBe('bun');
	expect(suite(path, Buffer.from("import type {Page} from '@playwright/test'"))).toBe('bun');
	expect(() =>
		suite(path, Buffer.from(browser + "import {expect} from 'bun:test'; expect(1);"))
	).toThrow('Mixed test runners');
});

test('the verifier rejects duplicate and empty assignments before executing code', async () => {
	const check = testFile('a'.repeat(64), 'missing.test.ts');
	for (const checks of [[], [check, check]])
		await expect(collect('.', { checks, sources: {} }, 1)).rejects.toThrow('Invalid assignment');
});
