// A local preview measures committed inputs. Only the Live verifier can authorize composition.
import { afterAll, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { realpathSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'pre-push-tree-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const sh = (cwd: string, ...args: string[]) => {
	const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
	if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
	return r.stdout.trim();
};
const commit = (cwd: string, file: string, text: string) => {
	writeFileSync(join(cwd, file), text);
	sh(cwd, 'add', file);
	sh(cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', file);
};

/** A bare origin with main, and a clone on a branch made from it. */
function repo(name: string) {
	const origin = join(root, `${name}.git`);
	const seed = join(root, `${name}-seed`);
	const ws = join(root, name);
	spawnSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
	spawnSync('git', ['init', '-q', '-b', 'main', seed]);
	commit(seed, 'a.txt', 'a\n');
	sh(seed, 'remote', 'add', 'origin', origin);
	sh(seed, 'push', '-q', 'origin', 'main');
	spawnSync('git', ['clone', '-q', origin, ws]);
	sh(ws, 'checkout', '-qb', 'avenMAIA/i-1');
	commit(ws, 'b.txt', 'b\n');
	return { seed, ws };
}

test('local preview pins HEAD even if main advances or origin is offline', async () => {
	const { previewHead } = await import('../scripts/gates-changed');
	const { seed, ws } = repo('behind');
	const head = sh(ws, 'rev-parse', 'HEAD');
	const base = sh(ws, 'rev-parse', 'origin/main');
	commit(seed, 'a.txt', 'main moved\n');
	sh(seed, 'push', '-q', 'origin', 'main');
	expect(previewHead(ws)).toBe(head);
	expect(sh(ws, 'rev-parse', 'origin/main')).toBe(base);
	sh(ws, 'remote', 'remove', 'origin');
	expect(previewHead(ws)).toBe(head);
});

test('local edits, staging and untracked files prevent preview', async () => {
	const { previewHead } = await import('../scripts/gates-changed');
	const { ws } = repo('dirty');
	writeFileSync(join(ws, 'new.ts'), 'x');
	expect(() => previewHead(ws)).toThrow();
	sh(ws, 'add', 'new.ts');
	expect(() => previewHead(ws)).toThrow();
	commit(ws, 'new.ts', 'x');
	writeFileSync(join(ws, 'b.txt'), 'changed');
	expect(() => previewHead(ws)).toThrow();
});

test('gates:changed refuses uncommitted inputs before it measures anything', () => {
	const { ws } = repo('refused');
	writeFileSync(join(ws, 'loose.ts'), 'x\n');
	const preview = {
		intent: 'I-1',
		columns: [
			'name',
			'runner',
			'path',
			'test',
			'rule',
			'tolerance',
			'baseline',
			'main',
			'def',
			'source'
		],
		gates: [['G-1', 'metric', 'gate.ts', null, '== 0', 0, null, 0, 'abcdefabcdef', 'abcdefabcdef']]
	};
	const file = join(root, 'preview.json');
	writeFileSync(file, JSON.stringify(preview));
	const r = spawnSync('bun', [resolve('scripts/gates-changed.ts'), file], {
		cwd: ws,
		encoding: 'utf8'
	});
	expect(r.status).toBe(4);
	expect(r.stderr).toContain('git status');
	expect(r.stdout).not.toMatch(/Measuring|passed/);
});

test('a worker commits before the check, and pushes only on exit 0', () => {
	const worker = readFileSync('cloud/worker.md', 'utf8');
	const build = worker.split('5. Build it')[1]?.split('6. Run')[0];
	const repair = worker
		.split('### Review and repair')[1]
		?.split('### Submission and handoff')[0]
		?.split('Fix it on the branch')[1];
	for (const section of [build, repair]) {
		expect(section).toMatch(
			/commit.*bun run ci:lanes.*bun run gates:changed.*push only on\s+exit\s+0/is
		);
		expect(section).not.toMatch(/merge origin\/main/i);
	}
	expect(build).toContain('`gate.preview`');
	expect(repair).toContain('fresh preview');
	expect(build).toMatch(/exit\s+3/i);
	expect(build).toMatch(/exit\s+4/i);
});
