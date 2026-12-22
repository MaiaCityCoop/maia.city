// No file that every change rewrites. Two branches that each add a migration merge into each
// other without a conflict: each migration has its own lock file, and new migrations are named by
// their UTC time instead of the next free number (two PRs took 0014 on 2026-12-07). The API surface
// has no file at all: surface() reads it from the code.
import { expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkMigrations, migrationName, writeLocks } from '../scripts/golden';

const git = (dir: string, ...args: string[]) => {
	const p = Bun.spawnSync(['git', ...args], {
		cwd: dir,
		env: {
			PATH: process.env.PATH ?? '',
			HOME: dir,
			GIT_AUTHOR_NAME: 't',
			GIT_AUTHOR_EMAIL: 't@t',
			GIT_COMMITTER_NAME: 't',
			GIT_COMMITTER_EMAIL: 't@t'
		}
	});
	return { ok: p.exitCode === 0, out: `${p.stdout}${p.stderr}` };
};

/** One branch's change: a migration, written and locked as the tools do it. */
function change(dir: string, branch: string, slug: string, at: Date) {
	git(dir, 'checkout', '-q', '-b', branch, 'main');
	writeFileSync(join(dir, 'db/migrations/env', migrationName(slug, at)), `-- ${slug}\n`);
	writeLocks(dir);
	git(dir, 'add', '-A');
	git(dir, 'commit', '-qm', branch);
}

test('two branches that each add a migration merge without a conflict', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-shared-'));
	git(dir, 'init', '-q', '-b', 'main');
	for (const scope of ['accounts', 'env'])
		mkdirSync(join(dir, 'db/migrations', scope), { recursive: true });
	writeFileSync(join(dir, 'db/migrations/env/0001_init.sql'), '-- init\n');
	writeLocks(dir);
	git(dir, 'add', '-A');
	git(dir, 'commit', '-qm', 'base');

	change(dir, 'a', 'alpha', new Date('2026-12-08T10:00:00Z'));
	change(dir, 'b', 'beta', new Date('2026-12-08T10:00:01Z'));

	git(dir, 'checkout', '-q', 'main');
	expect(git(dir, 'merge', '-q', '--no-edit', 'a').ok).toBe(true);
	const second = git(dir, 'merge', '-q', '--no-edit', 'b');
	expect(second.out).not.toContain('CONFLICT');
	expect(second.ok).toBe(true);
	expect(checkMigrations(dir)).toEqual([]);
});

test('an edited migration and a gap in the numbering are caught', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-shared-'));
	for (const scope of ['accounts', 'env'])
		mkdirSync(join(dir, 'db/migrations', scope), { recursive: true });
	writeFileSync(join(dir, 'db/migrations/env/0001_init.sql'), '-- init\n');
	writeLocks(dir);

	writeFileSync(join(dir, 'db/migrations/env/0001_init.sql'), '-- init, edited\n');
	writeLocks(dir);
	expect(checkMigrations(dir)).toEqual(['env/0001_init.sql: changed']);
	writeFileSync(join(dir, 'db/migrations/env/0003_skip.sql'), '-- gap\n');
	writeLocks(dir);
	expect(checkMigrations(dir)).toContain('env: legacy numbering has a gap');
	expect(migrationName('add_x', new Date('2026-12-08T09:08:07Z'))).toBe('20261208090807_add_x.sql');
});

test('the repository has no file every change rewrites', () => {
	expect(existsSync('test/golden/surface.json')).toBe(false);
	expect(existsSync('test/golden/surface')).toBe(false);
	// The numbered migrations' lock is frozen; new migrations lock themselves, one file each.
	const legacy = JSON.parse(readFileSync('db/migrations/lock.json', 'utf8')) as Record<
		string,
		string
	>;
	expect(Object.keys(legacy).every((f) => /^\w+\/\d{4}_/.test(f))).toBe(true);
	expect(readFileSync('package.json', 'utf8')).not.toContain('lock.json');
	expect(checkMigrations()).toEqual([]);
});
