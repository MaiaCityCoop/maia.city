import { expect, test, beforeAll, afterAll } from 'bun:test';
import { fixtureGit } from './helpers/git';
import { symlinkSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { scannerTree } from './helpers/scanner-tree';
import { verifySupport } from '../delivery/support';
import { checkout } from '../delivery/checkout';
import { compose } from '../delivery/compose';
import { bind, sourceHash, type Bound } from '../api/gates/snapshot';
import { resolution } from '../api/gates/pinned';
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
let runner: string, checks: Bound[], accept: (tree: string, proposed?: Bound[]) => string | null;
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
		(tree) => accept(tree)
	);
	expect(result.conflicts).toEqual([]);
	expect(result.refused).toEqual([
		{ id: '1', why: 'test/nested/assert.ts differs from the signed runner' },
		{ id: '3', why: 'db/migrations/env/new.sql is pinned but not in the signed runner' }
	]);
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
	const result = compose(dir, runner, changes, (tree) => allows(tree));
	expect(result.conflicts).toEqual([]);
	// I-484: each says the rule that kept it out, naming the file.
	const access = 'test/golden/access/new.op.json differs from the signed runner';
	expect(result.refused).toEqual([
		{ id: '0', why: access },
		{ id: '1', why: access },
		{ id: '2', why: 'gates/required.test.ts is missing or not the bytes its check declares' }
	]);
	expect(git('rev-parse', result.tip + '^{tree}')).toBe(git('rev-parse', current + '^{tree}'));
	// The composed candidate is held to the signed tool without exception.
	expect(() => verifySupport(dir, result.tip!, checks, dir, tool)).not.toThrow();
	for (const head of [behind, widened])
		expect(() => verifySupport(dir, head, checks, dir, tool)).toThrow(
			'Verification support mismatch'
		);
	// Once the base caught up, an ordinary change needs nothing special.
	const next = verifySupport(dir, result.tip!, checks, dir, tool);
	expect(
		compose(dir, result.tip!, [{ id: '9', head: behind }], (tree) => next(tree)).conflicts
	).toEqual([]);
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
	const result = compose(dir, runner, changes, (tree) => accept(tree));
	expect(result.conflicts).toEqual(['4', '5', '7', '8']);
	expect(result.refused).toEqual([
		{ id: '0', why: 'Unsafe input alias.ts' },
		{ id: '1', why: 'Missing scanner input src/**/*.svelte' },
		{ id: '2', why: 'Mixed test runners e2e/mixed.spec.ts' },
		{ id: '3', why: 'Invalid test mount test/invalid mount.test.ts' }
	]);
	expect(result.unavailable).toEqual(['4']);
	expect(git('rev-parse', result.tip + '^{tree}')).toBe(git('rev-parse', good + '^{tree}'));
	expect(git('show', '-s', '--format=%P', result.tip!)).toBe(runner + ' ' + good);
	expect(() => compose(dir, missing, changes, (tree) => accept(tree))).toThrow(
		'Invalid composition base'
	);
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
	expect(accept(commit())).not.toBeNull();
});
test.each([...deploymentInputs, ...proofInputs])('rejects removal of pinned input %s', (path) => {
	git('checkout', '-q', '--detach', runner);
	git('mv', path, 'moved');
	expect(accept(commit())).not.toBeNull();
});
test('rejects untracked shadows and removal of the imported module', () => {
	git('checkout', '-q', '--detach', runner);
	put('test/shadow.js');
	expect(() => verifySupport(dir, runner, checks, dir, runner)).toThrow(
		'Untracked verification inputs'
	);
	git('mv', 'test/nested/assert.ts', 'test/moved.ts');
	expect(accept(commit())).not.toBeNull();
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
	expect(accept(commit())).not.toBeNull();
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
		expect(allows(commit()) === null).toBe(allowed);
	}
});

// I-467: what judges may not change together with what it judges.
const judge = [
	'delivery/runner.ts',
	'delivery/support.ts',
	'.github/workflows/verify-snapshot.yml',
	'.github/actions/setup/action.yml',
	'api/gates/rule.ts',
	'api/gates/snapshot.ts',
	'api/ops/snapshot.ts',
	'api/ops/snapshot-sign.ts',
	'api/ops/policy-plan.ts',
	'api/ops/release-review.ts',
	'api/ops/gates.ts',
	'api/ops/gate-changes.ts',
	'api/ops/admission.ts',
	'api/ops/passkey.ts',
	'api/ops/submission.ts',
	'api/ops/intent-edit.ts',
	'api/ops/review.ts',
	'api/ops/reviews.ts',
	'api/ops/ready.ts',
	'api/ops/ready-checks.ts',
	'test/self-drive.test.ts',
	'api/ops/registry.ts',
	'api/ops/run.ts',
	'gates/test-forgery.ts',
	'gates/verdict-writers.ts',
	'src/lib/SignRelease.svelte',
	'src/lib/release-card.ts',
	'src/lib/SignChecks.svelte',
	'src/lib/check-card.ts',
	'scripts/gate-results.ts',
	'scripts/gate-sandbox.ts',
	'models/Pipeline.tla',
	'test/snapshot-sign.test.ts',
	'test/checks-travel-sql.test.ts',
	'gates/release-card.test.ts',
	'gates/promote.test.ts',
	'gates/pipeline-model.test.ts'
];
test.each(judge)('an intent cannot change or add %s of the judge', (path) => {
	git('checkout', '-q', '--detach', runner);
	put(path, '-- weakened');
	expect(accept(commit())).not.toBeNull();
});

const metric = (path: string, source: string, rule = '== 0'): Bound =>
	bind(
		{
			runner: 'metric',
			source: sourceHash(Buffer.from(source)),
			rule,
			baseline: null,
			tolerance: 0
		},
		path
	);
const from = (change: () => void) => {
	git('checkout', '-q', '--detach', runner);
	change();
	return commit();
};
test('a declared metric travels as exactly its declared bytes, and nothing beside it', () => {
	const path = 'gates/arch/new.ts';
	const source = 'console.log(0)';
	const declared = metric(path, source);
	const tree = from(() => put(path, source));
	expect(accept(tree)).not.toBeNull(); // nobody declared it
	expect(accept(tree, [...checks, declared])).toBeNull();
	expect(accept(tree, [...checks, metric(path, 'console.log(1)')])).not.toBeNull();
	const helper = from(() => {
		put(path, source);
		put('test/helpers/dynamic.ts', 'export const expected=3');
	});
	expect(accept(helper, [...checks, declared])).not.toBeNull();
	// A part of the judge stays put even when somebody declares it a metric.
	const rule = from(() => put('api/gates/rule.ts', source));
	expect(accept(rule, [...checks, metric('api/gates/rule.ts', source)])).not.toBeNull();
});
test('nothing of the judge travels under another name: a retired judge test declared as a metric stays out', () => {
	for (const path of judge.filter((p) => p.endsWith('.ts'))) {
		const source = 'console.log(1)';
		const tree = from(() => put(path, source));
		const left = checks.filter((c) => c.path !== path);
		expect([path, accept(tree, [...left, metric(path, source, '== 1')]) === null]).toEqual([
			path,
			false
		]);
	}
});
test('a metric anything uses as a helper cannot travel, one that a test runs as a program can', () => {
	const path = 'gates/arch/shared.ts';
	const source = 'console.log(0)';
	const declared = metric(path, source);
	const users: [string, string, boolean][] = [
		['gates/more/user.ts', "import '../arch/shared';console.log(0)", false],
		['e2e/user.ts', "import '../gates/arch/shared';", false],
		[
			'e2e/joined.spec.ts',
			"import {test} from '@playwright/test';const f='gates/arch/shared.ts';",
			false
		],
		['scripts/user.ts', "const f = 'shared';", false],
		['test/static.test.ts', "import {test} from 'bun:test';import '../gates/arch/shared';", false],
		[
			'test/late.test.ts',
			"import {test} from 'bun:test';await import('../gates/arch/shared.ts');",
			false
		],
		[
			'test/joined.test.ts',
			"import {test} from 'bun:test';await import(['..','gates','arch','shared.ts'].join('/'));",
			false
		],
		[
			'test/template.test.ts',
			"import {test} from 'bun:test';const n='shared';await import(`../gates/arch/${n}`);",
			false
		],
		[
			'test/proof.test.ts',
			"import {test} from 'bun:test';Bun.spawnSync(['bun','gates/arch/shared.ts']);",
			true
		]
	];
	for (const [file, text, allowed] of users) {
		// The user is already there, as in main and in every tree built on it.
		const base = from(() => put(file, text));
		const allows = verifySupport(dir, base, checks, dir, base);
		put(path, source);
		const why = allows(commit(), [...checks, declared]);
		expect([file, why === null]).toEqual([file, allowed]);
		// I-484: the refusal names the rule and the file, as the builder must read it.
		if (file === 'test/joined.test.ts') expect(why).toBe(`a suite computes an import: ${file}`);
		if (file === 'test/static.test.ts') expect(why).toBe(`${file} imports ${path}`);
	}
});
test('a changed test check must be in the tree with its declared bytes', () => {
	const path = 'gates/required.test.ts';
	const source = "import {test} from 'bun:test';test('always',()=>{})";
	const tree = from(() => put(path, source));
	const others = checks.filter((c) => c.path !== path);
	const old = checks.find((c) => c.path === path)!;
	const changed = bind({ ...old.check, source: sourceHash(Buffer.from(source)) }, path);
	expect(accept(tree)).not.toBeNull();
	expect(accept(tree, [...others, changed])).toBeNull();
	expect(accept(tree, [...others, old])).not.toBeNull();
	expect(accept(tree, [...others, changed, old])).not.toBeNull();
});

test('every script a CI lane runs is held to the tool on main', () => {
	for (const name of LANES.flat()) {
		const was = resolution(JSON.stringify({ scripts: { [name]: 'a' } }));
		expect(resolution(JSON.stringify({ scripts: { [name]: 'b' } })), name).not.toBe(was);
	}
	const own = (dev: string) => resolution(JSON.stringify({ scripts: { dev } }));
	expect(own('a')).toBe(own('b'));
});
