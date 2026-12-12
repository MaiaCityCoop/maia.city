import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkout, scannerInputs } from '../delivery/checkout';

test('incomplete trees, changed helpers and omitted tests cannot produce a clean measurement', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-inventory-'));
	const git = (...args: string[]) =>
		execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
	const put = (path: string, data = '') => {
		const file = join(dir, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, data);
	};
	try {
		git('init', '-q');
		const files = scannerInputs.map((p) => (p.endsWith('/') ? p + 'fixture.ts' : p));
		for (const f of files) put(f);
		put('test/one.test.ts', '1');
		git('add', '-f', '.');
		const commit = () => {
			git(
				'-c',
				'user.name=Fixture',
				'-c',
				'user.email=test@example.invalid',
				'commit',
				'-qm',
				'fixture'
			);
			return git('rev-parse', 'HEAD');
		};
		const tip = commit();
		const tests = checkout(dir, tip);
		expect(tests).toHaveLength(1);
		expect(checkout(dir, tip, tests)).toEqual(tests);
		expect(() => checkout(dir, tip, [])).toThrow('Unassigned test');
		expect(() => checkout(dir, '0'.repeat(40))).toThrow('Wrong checkout');
		put('gates/fixture.ts', 'changed');
		expect(() => checkout(dir, tip)).toThrow('Changed input');
		git('add', 'gates/fixture.ts');
		expect(() => checkout(dir, tip)).toThrow('Index mismatch');
		git('restore', '--staged', '--worktree', 'gates/fixture.ts');
		for (const f of files) {
			rmSync(join(dir, f));
			expect(() => checkout(dir, tip)).toThrow();
			put(f);
		}
		git('rm', '-q', 'src/fixture.ts');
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
