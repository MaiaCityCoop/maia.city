import { expect, test, beforeAll, afterAll } from 'bun:test';
import { fixtureGit } from './helpers/git';
import { symlinkSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { scannerTree } from './helpers/scanner-tree';
import { verifySupport } from '../delivery/support';
import { checkout } from '../delivery/checkout';
import { compose } from '../delivery/compose';
import { resolution } from '../api/gates/pinned';
import type { Bound } from '../api/gates/snapshot';
import { LANES } from '../scripts/ci-lanes';

const dir = mkdtempSync(join(tmpdir(), 'maia-support-'));
const git = fixtureGit(dir, 'Local');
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
const proofInputs = [
	'scripts/lean-access.ts',
	'lean/lakefile.toml',
	'lean/lake-manifest.json',
	'lean/lean-toolchain',
	'lean/Ladder.lean',
	'lean/Ladder/AccessSpec.lean',
	'lean/Ladder/Rule.lean',
	'lean/Main.lean'
];
let runner: string, checks: Bound[], accept: (tree: string) => boolean;
beforeAll(() => {
	git('init', '-q');
	// compose runs its own Git subprocess, just as on the trusted publisher.
	git('config', '--local', 'user.name', 'Local fixture');
	git('config', '--local', 'user.email', 'fixture@example.invalid');
	for (const path of [...scannerTree, ...proofInputs, 'lean/Ladder/AccessData.lean']) put(path);
	put(
		'gates/required.test.ts',
		"import {verify} from '../test/check';import {value} from '../src/fixture';verify(value)"
	);
	put('test/check.ts', "export {verify} from './nested/assert'");
	put(
		'test/nested/assert.ts',
		"export function verify(n:number){if(n!==1)throw Error('wrong value')}"
	);
	put('e2e/board.spec.ts', "import { test } from '@playwright/test'; test('board', () => {})");
	put('e2e/serve.ts', 'export const port=5173');
	put('test/helpers/dynamic.ts', 'export const expected=1');
	put('test/golden/access/intent.submit.json', '["admin"]');
	put('db/migrations/lock/env/old.sql.blake3', 'first');
	put('db/migrations/env/old.sql', 'select 1');
	put('db/seed.sql', 'select 1');
	put('api/jobs.ts', 'export const jobs=[]');
	put('src/fixture.ts', 'export const value=1');
	runner = commit();
	checks = checkout(dir, runner);
	accept = verifySupport(dir, runner, checks, dir, runner);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('a helper substitution and an unapproved migration cannot block an independent product change with a new test', () => {
	const path = 'test/nested/assert.ts';
	put(path, 'export function verify(n:number){}');
	const bad = commit();
	expect(checkout(dir, bad, checks)).toEqual(checks);
	expect(() => verifySupport(dir, bad, checks, dir, runner)).toThrow(
		'Verification support mismatch'
	);
	git('checkout', '-q', '--detach', runner);
	put('db/migrations/env/new.sql', 'select 2');
	put('db/migrations/lock/env/new.sql.blake3', 'second');
	const migration = commit();
	expect(() => verifySupport(dir, migration, checks, dir, runner)).toThrow(
		'Verification support mismatch'
	);
	git('checkout', '-q', '--detach', runner);
	put('src/fixture.ts', 'export const value=2');
	put('lean/Ladder/AccessData.lean', '-- regenerated');
	put('lean/Ladder/New.lean', '-- unrelated');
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
			{ head: good, id: '2' },
			{ head: migration, id: '3' }
		],
		accept
	);
	expect(result.conflicts).toEqual(['1', '3']);
	expect(git('rev-parse', result.tip + '^{tree}')).toBe(git('rev-parse', good + '^{tree}'));
	expect(() =>
		compose(dir, runner, [{ head: good, id: '2' }], () => {
			throw Error('inventory unavailable');
		})
	).toThrow('inventory unavailable');
});

test('a signed tool ahead of the base accepts only changes that bring its inputs along', () => {
	git('checkout', '-q', '--detach', runner);
	put('test/golden/access/new.op.json', '["admin"]');
	put('test/helpers/dynamic.ts', 'export const expected=2');
	const tool = commit();
	expect(() => verifySupport(dir, runner, checks, dir, tool)).toThrow(
		'Verification support mismatch'
	);
	const allows = verifySupport(dir, runner, checks, dir, tool, 'base');

	put('src/fixture.ts', 'export const value=5');
	const current = commit();
	git('checkout', '-q', '--detach', runner);
	put('src/other.ts', 'export const value=6');
	const behind = commit();
	put('test/golden/access/new.op.json', '["admin","agent"]');
	put('test/helpers/dynamic.ts', 'export const expected=2');
	const widened = commit();
	git('checkout', '-q', '--detach', tool);
	put('gates/required.test.ts', 'replaced');
	const weakened = commit();

	const changes = [behind, widened, weakened, current].map((head, i) => ({ id: String(i), head }));
	const result = compose(dir, runner, changes, allows);
	expect(result.conflicts).toEqual(['0', '1', '2']);
	expect(git('rev-parse', result.tip + '^{tree}')).toBe(git('rev-parse', current + '^{tree}'));
	// The composed candidate is held to the signed tool without exception.
	expect(() => verifySupport(dir, result.tip!, checks, dir, tool)).not.toThrow();
	for (const head of [behind, widened])
		expect(() => verifySupport(dir, head, checks, dir, tool)).toThrow(
			'Verification support mismatch'
		);
	// Once the base caught up, an ordinary change needs nothing special.
	const next = verifySupport(dir, result.tip!, checks, dir, tool);
	expect(compose(dir, result.tip!, [{ id: '9', head: behind }], next).conflicts).toEqual([]);
});

test('one incompatible tree or missing head cannot poison its peers', () => {
	const edit = (change: () => void) => {
		git('checkout', '-q', '--detach', runner);
		change();
		return commit();
	};
	const missing = 'e'.repeat(40);
	const good = edit(() => put('src/fixture.ts', 'export const value=3'));
	const heads = [
		edit(() => symlinkSync('src/fixture.ts', join(dir, 'alias.ts'))),
		edit(() => git('rm', '-q', 'src/fixture.svelte')),
		edit(() => put('e2e/mixed.spec.ts', "import 'bun:test';import '@playwright/test';")),
		edit(() => put('test/invalid mount.test.ts')),
		missing,
		git('commit-tree', runner + '^{tree}', '-m', 'unrelated'),
		good,
		edit(() => put('src/fixture.ts', 'export const value=4')),
		git('rev-parse', runner + ':src/fixture.ts')
	];
	const changes = heads.map((head, i) => ({ id: String(i), head }));
	const result = compose(dir, runner, changes, accept);
	expect(result.conflicts).toEqual(['0', '1', '2', '3', '4', '5', '7', '8']);
	expect(result.unavailable).toEqual(['4']);
	expect(git('rev-parse', result.tip + '^{tree}')).toBe(git('rev-parse', good + '^{tree}'));
	expect(git('show', '-s', '--format=%P', result.tip!)).toBe(runner + ' ' + good);
	expect(() => compose(dir, missing, changes, accept)).toThrow('Invalid composition base');
	expect(() => accept(missing)).toThrow();
});

const deploymentInputs = [
	'e2e/board.spec.ts',
	'e2e/serve.ts',
	'test/helpers/dynamic.ts',
	'db/seed.sql',
	'db/migrations/env/old.sql',
	'db/migrations/lock/env/old.sql.blake3',
	'neon.ts',
	'api/jobs.ts'
];
test.each([
	...deploymentInputs,
	...proofInputs,
	'scripts/lean-access.js',
	'lean/lakefile.lean',
	'lean/Ladder/lakefile.toml',
	'lean/Ladder/lakefile.lean',
	'lean/.lake/build/lib/lean/Ladder/Access.olean',
	'lean/Ladder/AccessData.olean',
	'scripts/golden.ts',
	'scripts/ci-lanes.ts',
	'scripts/pool.js',
	'scripts/tlc.ts',
	'playwright.config.ts',
	'scripts/golden/index.ts',
	'scripts/tsconfig.json',
	'db/migrations/lock/env/new.sql.blake3',
	'db/migrations/env/new.sql',
	'test/check.js',
	'e2e/serve.js',
	'e2e/new.spec.ts',
	'test/helpers/dynamic.js',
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
test.each([...deploymentInputs, ...proofInputs])('rejects removal of pinned input %s', (path) => {
	git('checkout', '-q', '--detach', runner);
	git('mv', path, 'moved');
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

test.each([
	'ci:lanes',
	'model',
	'proofs',
	'test:e2e',
	'build:e2e',
	'build:fn',
	'test:bundle',
	'lint',
	'typecheck',
	'build',
	'check:neon',
	'test',
	'prepare',
	'postinstall',
	'pretest:e2e',
	'postbuild:fn'
])('rejects candidate changes to package command %s', (name) => {
	git('checkout', '-q', '--detach', runner);
	put('package.json', JSON.stringify({ scripts: { [name]: 'echo changed' } }));
	expect(accept(commit())).toBe(false);
});
test('existing verification commands cannot be removed or replaced while unrelated scripts can change', () => {
	git('checkout', '-q', '--detach', runner);
	const scripts = { 'ci:lanes': 'bun scripts/ci-lanes.ts', dev: 'vite dev' };
	put('package.json', JSON.stringify({ scripts }));
	const base = commit();
	const allows = verifySupport(dir, base, checks, dir, base);
	for (const [pkg, allowed] of [
		[{ scripts: { ...scripts, dev: 'vite dev --open' }, version: '2.0.0' }, true],
		[{ scripts: { ...scripts, 'ci:lanes': 'echo changed' } }, false],
		[{ scripts: { dev: 'vite dev' } }, false],
		[{ scripts, trustedDependencies: ['example'] }, false]
	] as const) {
		put('package.json', JSON.stringify(pkg));
		expect(allows(commit())).toBe(allowed);
	}
});

test('every script a CI lane runs is held to the tool on main', () => {
	for (const name of LANES.flat()) {
		const was = resolution(JSON.stringify({ scripts: { [name]: 'a' } }));
		expect(resolution(JSON.stringify({ scripts: { [name]: 'b' } })), name).not.toBe(was);
	}
	const own = (dev: string) => resolution(JSON.stringify({ scripts: { dev } }));
	expect(own('a')).toBe(own('b'));
});
