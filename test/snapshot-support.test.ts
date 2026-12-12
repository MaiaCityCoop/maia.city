import { expect, test, beforeAll, afterAll } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { scannerTree } from './helpers/scanner-tree';
import { verifySupport } from '../delivery/support';
import { checkout } from '../delivery/checkout';
import { compose } from '../delivery/compose';
import type { Bound } from '../api/gates/snapshot';

const dir = mkdtempSync(join(tmpdir(), 'maia-support-'));
const git = (...args: string[]) =>
	execFileSync('git', ['-c', 'user.name=Local', '-c', 'user.email=test@example.invalid', ...args], {
		cwd: dir,
		encoding: 'utf8'
	}).trim();
const put = (path: string, data = '{}') => {
	const file = join(dir, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, data);
};
const commit = () => {
	git('add', '-f', '.');
	git('commit', '-qm', 'fixture');
	return git('rev-parse', 'HEAD');
};
let runner: string, checks: Bound[], accept: (tree: string) => boolean;
beforeAll(() => {
	git('init', '-q');
	for (const path of scannerTree) put(path);
	put(
		'gates/required.test.ts',
		"import {verify} from '../test/check';import {value} from '../src/fixture';verify(value)"
	);
	put('test/check.ts', "export {verify} from './nested/assert'");
	put(
		'test/nested/assert.ts',
		"export function verify(n:number){if(n!==1)throw Error('wrong value')}"
	);
	put('test/golden/access/intent.submit.json', '["admin"]');
	put('src/fixture.ts', 'export const value=1');
	runner = commit();
	checks = checkout(dir, runner);
	accept = verifySupport(dir, runner, checks, dir, runner);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('one committed helper substitution cannot block an independent product change with a new test', () => {
	const path = 'test/nested/assert.ts';
	put(path, 'export function verify(n:number){}');
	const bad = commit();
	expect(checkout(dir, bad, checks)).toEqual(checks);
	expect(() => verifySupport(dir, bad, checks, dir, runner)).toThrow(
		'Verification support mismatch'
	);
	git('checkout', '-q', '--detach', runner);
	put('src/fixture.ts', 'export const value=2');
	put('test/new.test.ts', "import {test} from 'bun:test';test('extra',()=>{})");
	put('package.json', '{"scripts":{"dev":"updated"}}');
	put('delivery/fixture.ts', 'export const current=1');
	const good = commit();
	expect(checkout(dir, good)).toHaveLength(2);
	expect(() => verifySupport(dir, good, checks, dir, runner)).not.toThrow();
	const result = compose(
		dir,
		runner,
		[
			{ head: bad, id: '1' },
			{ head: good, id: '2' }
		],
		accept
	);
	expect(result.conflicts).toEqual(['1']);
	expect(git('rev-parse', result.tip + '^{tree}')).toBe(git('rev-parse', good + '^{tree}'));
	expect(() =>
		compose(dir, runner, [{ head: good, id: '2' }], () => {
			throw Error('inventory unavailable');
		})
	).toThrow('inventory unavailable');
});

test.each([
	'test/check.js',
	'test/check.ts',
	'test/nested/package.json',
	'test/nested/tsconfig.json',
	'test/golden/access/intent.submit.json',
	'test/golden/access/new.json',
	'test/golden/prompts.json',
	'bun.lock',
	'package.json'
])('rejects changed support mount %s', (path) => {
	git('checkout', '-q', '--detach', runner);
	put(path, path.endsWith('.json') ? '{"type":"module"}' : 'export function verify(){}');
	expect(accept(commit())).toBe(false);
});
test('rejects untracked shadows and removal of the imported module', () => {
	git('checkout', '-q', '--detach', runner);
	put('test/shadow.js');
	expect(() => verifySupport(dir, runner, checks, dir, runner)).toThrow(
		'Untracked verification inputs'
	);
	git('mv', 'test/nested/assert.ts', 'test/moved.ts');
	expect(accept(commit())).toBe(false);
});
