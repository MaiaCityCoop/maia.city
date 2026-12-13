import { expect, test } from 'bun:test';
import { suite } from '../delivery/checkout';
import { collect, testFile } from '../delivery/verify';
import { createHash } from 'node:crypto';
import { plan, sourceHash } from '../api/gates/snapshot';
import { assertReview } from '../scripts/gates-changed';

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
		await expect(collect('.', { checks }, 1)).rejects.toThrow('Invalid assignment');
});

test('pre-push binds the reviewed head, full policy and exact preview without filters', () => {
	const head = 'a'.repeat(40);
	const checks = ['one', 'two'].map((name) =>
		testFile(sourceHash(Buffer.from(name)), name + '.test.ts')
	);
	const bytes = Buffer.from('full response');
	const hash = createHash('sha256').update(bytes).digest('hex');
	const pins = [head, plan(checks, checks).policy, hash];
	expect(() => assertReview(pins, head, bytes, checks)).not.toThrow();
	for (const wrong of [pins.slice(0, 2), [...pins, 'G-1']])
		expect(() => assertReview(wrong, head, bytes, checks)).toThrow('Review pins differ');
	expect(() => assertReview(pins, 'b'.repeat(40), bytes, checks)).toThrow('Review pins differ');
	expect(() => assertReview(pins, head, Buffer.from('edited'), checks)).toThrow(
		'Review pins differ'
	);
	expect(() => assertReview(pins, head, bytes, checks.slice(1))).toThrow('Review pins differ');
});
