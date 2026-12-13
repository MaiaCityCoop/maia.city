import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { fixtureGit } from './helpers/git';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REPOSITORY } from '../api/urls';
import { checkout, requireScannerInputs, verifyIntegration } from '../delivery/checkout';
import { testFile } from '../delivery/verify';
import { scannerTree } from './helpers/scanner-tree';

test('incomplete trees, changed helpers and omitted tests cannot produce a clean measurement', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-inventory-'));
	const git = fixtureGit(dir);
	const put = (path: string, data = '') => {
		const file = join(dir, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, data);
	};
	try {
		git('init', '-q');
		const files = scannerTree;
		for (const f of files) put(f);
		put('test/one.test.ts', '1');
		git('add', '-f', '.');
		const commit = () => {
			git('commit', '-qm', 'fixture');
			return git('rev-parse', 'HEAD');
		};
		const tip = commit();
		const tests = checkout(dir, tip);
		expect(tests).toHaveLength(1);
		expect(checkout(dir, tip, tests)).toEqual(tests);
		expect(() => checkout(dir, tip, [])).toThrow('Unassigned test');
		const retained = testFile(tests[0].check.source, 'gates/injected.test.ts');
		put(retained.path, '1');
		expect(() => checkout(dir, tip, [...tests, retained])).toThrow('Untracked source');
		expect(() => checkout(dir, tip, undefined, [retained])).toThrow('Untracked source');
		const edited = testFile('0'.repeat(64), tests[0].path);
		expect(() => checkout(dir, tip, undefined, [edited])).toThrow('Source mismatch');
		expect(checkout(dir, tip, undefined, tests)).toEqual(tests);
		expect(() => checkout(dir, '0'.repeat(40))).toThrow('Wrong checkout');
		put('gates/fixture.ts', 'changed');
		expect(() => checkout(dir, tip)).toThrow('Changed input');
		git('add', 'gates/fixture.ts');
		expect(() => checkout(dir, tip)).toThrow('Index mismatch');
		git('restore', '--staged', '--worktree', 'gates/fixture.ts');
		// One real missing file exercises filesystem failure. The table below checks
		// each missing scope without starting three Git processes per input.
		rmSync(join(dir, 'db/fixture.sql'));
		expect(() => checkout(dir, tip)).toThrow('db/fixture.sql');
		put('db/fixture.sql');
		git('rm', '-q', 'src/fixture.svelte');
		const missing = commit();
		expect(() => checkout(dir, missing)).toThrow('Missing scanner input src/');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('every input and threshold binds the evidence to one snapshot and archive', async () => {
	const { bind, digest, manifest, plan, verdicts } = await import('../api/gates/snapshot');
	const hash = (s: string) => digest('fixture', s);
	const check = {
		runner: 'test' as const,
		source: hash('source'),
		rule: '== 1',
		baseline: null,
		tolerance: 0
	};
	const bound = bind(check, 'test/a.test.ts');
	const work = plan([bound], [bound]);
	const inputs = {
		tree: hash('tree'),
		dependencies: hash('deps'),
		runner: hash('runner'),
		toolchain: hash('tools'),
		environment: hash('env')
	};
	const m = manifest(work, inputs);
	for (const name of Object.keys(inputs)) {
		expect(manifest(work, { ...inputs, [name]: hash('changed') })).not.toBe(m);
		expect(() => manifest(work, { ...inputs, [name]: '' })).toThrow('Incomplete inputs');
	}
	for (const change of [
		{ rule: '== 0' },
		{ baseline: 1 },
		{ tolerance: 1 },
		{ source: hash('edited') }
	]) {
		const other = bind({ ...check, ...change }, bound.path);
		expect(manifest(plan([other], [other]), inputs)).not.toBe(m);
	}
	const measurements = [{ key: bound.key, value: 1 }];
	const proof = (snapshot: string, bundle: string) =>
		verdicts(work, measurements, snapshot, m, bundle).proof;
	expect(proof('1', hash('a'))).not.toBe(proof('2', hash('a')));
	expect(proof('1', hash('a'))).not.toBe(proof('1', hash('b')));
	expect(() => proof('1', '')).toThrow();
	expect(() => verdicts(work, [], '1', m, hash('a'))).toThrow();
});

test('every measured scope requires eligible tracked data even when a placeholder remains', () => {
	expect(() => requireScannerInputs(scannerTree)).not.toThrow();
	for (const path of scannerTree) {
		const remaining = scannerTree.filter((other) => other !== path);
		expect(() => requireScannerInputs(remaining), path).toThrow('Missing scanner input');
		for (const replacement of [
			'.hidden/' + path,
			'node_modules/' + path,
			path.replace(/[^/]+$/, '.hidden/entry.ts')
		]) {
			expect(() => requireScannerInputs([...remaining, replacement]), path).toThrow(
				'Missing scanner input'
			);
		}
	}
	for (const [path, replacement] of [
		['src/fixture.svelte', 'src/README.md'],
		['api/ops/fixture.ts', 'api/ops/fake.test.ts'],
		['api/routes/fixture.ts', 'api/routes/fake.d.ts'],
		['api/shared/fixture.ts', 'api/shared/fake.json'],
		['.github/workflows/test.yml', '.github/workflows/nested/fake.yml'],
		['db/fixture.sql', 'db/README.md']
	] as const)
		expect(() =>
			requireScannerInputs(scannerTree.map((p) => (p === path ? replacement : p)))
		).toThrow('Missing scanner input');
});

describe('offline integration proof', () => {
	const origin = 'https://github.com/' + REPOSITORY + '.git';
	const prefix = 'refs/remotes/origin/';
	let root: string;
	let ancestor: string;
	let candidate: ReturnType<typeof verifyIntegration>;
	beforeAll(() => {
		root = realpathSync(mkdtempSync(join(tmpdir(), 'maia-integration-')));
		const git = fixtureGit(root);
		git('init', '-q');
		git('remote', 'add', 'origin', origin);
		const commit = (file: string) => {
			writeFileSync(join(root, file), file);
			git('add', file);
			git('commit', '-qm', file);
			return git('rev-parse', 'HEAD');
		};
		ancestor = commit('ancestor');
		const base = commit('base');
		git('checkout', '-q', '--detach', ancestor);
		const head = commit('feature');
		git('checkout', '-q', '--detach', base);
		git('merge', '-q', '--no-ff', '-m', 'integration', head);
		const merge = git('rev-parse', 'HEAD');
		candidate = { pr: 811, base, head, merge, tree: git('rev-parse', 'HEAD^{tree}') };
		for (const [name, sha] of Object.entries({
			main: base,
			'pr/811/head': head,
			'pr/811/merge': merge
		}))
			git('update-ref', prefix + name, sha);
	});
	afterAll(() => rmSync(root, { recursive: true, force: true }));
	let dir: string;
	let git: ReturnType<typeof fixtureGit>;
	beforeEach(() => {
		dir = realpathSync(mkdtempSync(join(tmpdir(), 'maia-check-')));
		cpSync(root, dir, { recursive: true });
		git = fixtureGit(dir);
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));
	const verify = (edit: object = {}) =>
		verifyIntegration(dir, {
			repository: REPOSITORY,
			headRepository: REPOSITORY,
			...candidate,
			...edit
		});
	test('only clean same-repository candidates with exact pins pass', () => {
		expect(verify()).toEqual(candidate);
		for (const edit of [
			{ pr: 0 },
			{ pr: '811' },
			{ extra: true },
			{ repository: 'fork/repo' },
			{ headRepository: 'fork/repo' },
			{ head: candidate.base },
			{ tree: git('rev-parse', candidate.head + '^{tree}') },
			{ merge: ancestor }
		])
			expect(() => verify(edit)).toThrow();
		writeFileSync(join(dir, 'feature'), 'different');
		expect(() => verify()).toThrow();
	});
	test('both fetch and push URLs must match', () => {
		for (const key of ['remote.origin.pushurl', 'remote.origin.url']) {
			git('config', key, 'https://github.com/fork/repo');
			expect(() => verify()).toThrow();
			git('config', key, origin);
		}
		expect(verify()).toEqual(candidate);
	});
	for (const name of ['main', 'pr/811/head', 'pr/811/merge'])
		test('reject stale, missing and symbolic ' + name, () => {
			const ref = prefix + name;
			const prior = git('rev-parse', ref);
			git('update-ref', ref, ancestor);
			expect(() => verify()).toThrow();
			git('update-ref', '-d', ref);
			expect(() => verify()).toThrow();
			git('update-ref', 'refs/heads/alias', prior);
			git('symbolic-ref', ref, 'refs/heads/alias');
			expect(() => verify()).toThrow();
		});
	test('replace refs cannot substitute an object', () => {
		git('replace', candidate.merge, candidate.head);
		expect(() => verify()).toThrow('Replaced integration object');
	});
	check('reject single, reversed, duplicate and extra parents even with matching refs', () => {
		const { base, head, merge } = candidate;
		const raw = git('cat-file', 'commit', merge);
		const path = join(dir, '.git', 'fixture-commit');
		// Write the raw commit because commit-tree deduplicates parents.
		for (const parents of [[base], [head, base], [base, head, head], [base, head, ancestor]]) {
			writeFileSync(
				path,
				raw.replace(/^parent .*\nparent .*$/m, parents.map((p) => 'parent ' + p).join('\n')) + '\n'
			);
			const bad = git('hash-object', '-t', 'commit', '-w', path);
			git('update-ref', prefix + 'pr/811/merge', bad);
			git('update-ref', 'HEAD', bad);
			expect(() => verify({ merge: bad })).toThrow('Integration tree or parents');
		}
	});
});
