// Numbered migrations, applied once each and in order, per scope:
//   accounts → only the account system (live)   env → every environment
// Better Auth's own tables come from its migrator (account system only).
import { readdir, readFile } from 'node:fs/promises';
import type pg from 'pg';

export const LOCK_TIMEOUT = '5s';
const dir = new URL('../db/migrations/', import.meta.url);

async function applyScope(pool: pg.Pool, scope: 'accounts' | 'env', log: (m: string) => void) {
	await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
		scope text NOT NULL, version text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now(),
		PRIMARY KEY (scope, version))`);
	const done = new Set(
		(
			await pool.query<{ version: string }>(
				'SELECT version FROM schema_migrations WHERE scope = $1',
				[scope]
			)
		).rows.map((r) => r.version)
	);
	const files = (await readdir(new URL(`${scope}/`, dir))).filter((f) => f.endsWith('.sql')).sort();
	for (const file of files) {
		if (done.has(file)) continue;
		const sql = await readFile(new URL(`${scope}/${file}`, dir), 'utf8');
		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			// A change that cannot have its tables soon gives up whole: everything that asks for them
			// would otherwise wait behind it.
			await client.query(`SET LOCAL lock_timeout='${LOCK_TIMEOUT}'`);
			await client.query(sql);
			await client.query('INSERT INTO schema_migrations (scope, version) VALUES ($1, $2)', [
				scope,
				file
			]);
			await client.query('COMMIT');
			log(`applied ${scope}/${file}`);
		} catch (e) {
			await client.query('ROLLBACK');
			throw new Error(`migration ${scope}/${file} failed: ${(e as Error).message}`);
		} finally {
			client.release();
		}
	}
}

export async function migrate(
	pool: pg.Pool,
	opts: { accounts: boolean; seed: boolean; log?: (m: string) => void }
) {
	const log = opts.log ?? console.log;
	if (opts.accounts) {
		const { getMigrations } = await import('better-auth/db/migration');
		const { auth } = await import('./auth');
		const { runMigrations } = await getMigrations(auth.options);
		await runMigrations();
		await applyScope(pool, 'accounts', log);
	}
	await applyScope(pool, 'env', log);
	if (opts.seed) {
		await pool.query(await readFile(new URL('../db/seed.sql', import.meta.url), 'utf8'));
		log('seed applied (fills an empty board only)');
	}
}
