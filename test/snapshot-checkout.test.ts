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
