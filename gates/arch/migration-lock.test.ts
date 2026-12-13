// G (I-27, I-65) Migrations are append-only. Every migration's hash is locked and never changes,
// none disappears and every file is locked. The numbered ones (0001..) keep their frozen lock in
// db/migrations/lock.json and stay without gaps; new ones are named by their UTC time
// (<yyyymmddhhmmss>_slug.sql) and lock themselves in db/migrations/lock/<scope>/<file>.blake3,
// so parallel PRs never take the same number or edit the same lock.
import { expect, test } from 'bun:test';
import { files, text } from './lib';

test('every migration is locked and unchanged; numbered without gaps or named by time', async () => {
	const { migrationHashes } = await import('../../scripts/golden');
	const lock = JSON.parse(text('db/migrations/lock.json')) as Record<string, string>;
	for (const f of Object.keys(lock)) expect(f).toMatch(/^\w+\/\d{4}_[a-z0-9_]+\.sql$/);
	const root = 'db/migrations/lock/';
	for (const f of files('db/migrations/lock').filter((f) => f.endsWith('.blake3'))) {
		const name = f.slice(root.length, -'.blake3'.length);
		expect(name).toMatch(/^(accounts|env)\/\d{14}_[a-z0-9_]+\.sql$/);
		expect(lock[name]).toBeUndefined();
		lock[name] = text(f).trim();
	}
	const now = migrationHashes();
	for (const [f, h] of Object.entries(lock))
		expect(`${f} ${now[f] ?? 'missing'}`).toBe(`${f} ${h}`);
	for (const f of Object.keys(now)) expect(Object.keys(lock)).toContain(f);
	for (const scope of ['accounts', 'env']) {
		const names = Object.keys(now).filter((f) => f.startsWith(`${scope}/`));
		for (const f of names) expect(f).toMatch(/^\w+\/(\d{4}|\d{14})_[a-z0-9_]+\.sql$/);
		const nums = names.map((f) => /^\w+\/(\d{4})_/.exec(f)?.[1]).filter(Boolean);
		expect(nums.map(Number)).toEqual(nums.map((_, i) => i + 1));
	}
});
