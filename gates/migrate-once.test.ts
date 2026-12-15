// I-238: a gate run migrates the database once; every later in-memory startLocal restores a copy of
// that migrated state instead of replaying every migration (2.1-2.7 s down to about 0.3 s).
import { afterAll, expect, test } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { startLocal } from '../api/local';

const filesDir = `/tmp/maia-migrate-once-${process.pid}`;
let stop = async () => {};
afterAll(() => stop());

async function boot() {
	const lines: string[] = [];
	const local = await startLocal({
		dataDir: 'memory://',
		apiUrl: 'http://localhost:0',
		filesDir,
		log: (m) => lines.push(m)
	});
	stop = local.stop;
	const pool = local.adapters.db.pool;
	return { local, pool, applied: lines.filter((l) => l.startsWith('applied ')) };
}

test('the second in-memory start restores the migrated state and replays no migration', async () => {
	const envFiles = (await readdir(new URL('../db/migrations/env/', import.meta.url))).filter((f) =>
		f.endsWith('.sql')
	);

	const first = await boot();
	// a write in one start must not reach the next: each start gets a pristine copy
	await first.pool.query(
		`INSERT INTO schema_migrations (scope, version) VALUES ('env', 'zz-i238-probe.sql')`
	);
	await first.local.stop();

	const second = await boot();
	expect(second.applied).toEqual([]);
	const { rows } = await second.pool.query<{ version: string }>(
		`SELECT version FROM schema_migrations WHERE scope = 'env' ORDER BY version`
	);
	expect(rows.map((r) => r.version)).toEqual([...envFiles].sort());
	await second.local.stop();
	stop = async () => {};
});
