// G (I-27) Data invariants: after all migrations every table has a primary key (live queries
// and sync need one); the board's live SQL is deterministic (no clock or randomness); auth
// tables are created only by account-system migrations.
import { expect, test } from 'bun:test';
import { useLocal } from '../../test/helpers/local';
import { files, text } from './lib';
const { sql: query } = useLocal('gate-data-invariants');

test('every table has a primary key', async () => {
	const rows = await query(
		`SELECT t.table_name FROM information_schema.tables t
		 WHERE t.table_schema in ('public','delivery') AND t.table_type = 'BASE TABLE'
		   AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints c
		                   WHERE c.table_schema = t.table_schema AND c.table_name = t.table_name AND c.constraint_type = 'PRIMARY KEY')`
	);
	expect(rows.map((r) => r.table_name)).toEqual([]);
});

test('live queries are deterministic', async () => {
	const { START_QUERIES } = await import('../../api/ops/boot');
	const sqls = Object.entries(START_QUERIES);
	expect(Object.keys(START_QUERIES).sort()).toEqual([
		'intent.live',
		'intent.live_claims',
		'intent.live_prs'
	]);
	expect(sqls.length).toBeGreaterThanOrEqual(3);
	for (const [k, sql] of sqls)
		expect(
			`${k}: ${/\b(now|random|clock_timestamp|statement_timestamp|current_(date|time|timestamp))\b/i.test(sql)}`
		).toBe(`${k}: false`);
});

test('auth tables only in account-system migrations', () => {
	for (const f of files('db/migrations/env').filter((f) => f.endsWith('.sql'))) {
		const sql = text(f);
		expect(
			`${f}: ${/create table (if not exists )?"?(user|session|account|passkey|verification|jwks)"?\b/i.test(sql)}`
		).toBe(`${f}: false`);
	}
});
