// I-334: the adapter decides a timestamp's shape once. Every executor (PGlite's query and
// transaction, and pg's, which live and next run on Neon) answers timestamptz and timestamp
// columns as the ISO string the API has always answered (Date#toISOString), so no op converts a
// date by hand: G-354's dates count (instanceof Date in api/) is 0.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import type { Database } from '../api/adapters';

let db: Database;
let pgDb: Database;
let pool: pg.Pool;
useLocal('gate-timestamps');

beforeAll(async () => {
	const { getAdapters } = await import('../api/adapters');
	const { pgDatabase } = await import('../api/adapters/pg');
	db = getAdapters().db;
	pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
	pgDb = pgDatabase(pool);
});
afterAll(() => pool.end());

const SQL = `SELECT '2026-12-10 11:40:30.101+00'::timestamptz AS tz,
	'2026-12-10 11:40:30.101'::timestamp AS plain,
	NULL::timestamptz AS none,
	ARRAY['2026-01-02 03:04:05+00'::timestamptz] AS list`;
const WANT = {
	tz: '2026-12-10T11:40:30.101Z',
	plain: new Date('2026-12-10T11:40:30.101').toISOString(),
	none: null,
	list: ['2026-01-02T03:04:05.000Z']
};

test('every executor answers timestamps as ISO strings', async () => {
	const executors = { db, pg: pgDb };
	for (const [name, e] of Object.entries(executors)) {
		expect({ name, row: (await e.query(SQL))[0] }).toEqual({ name, row: WANT });
		const inTx = await e.transaction(async (t) => (await t.query(SQL))[0]);
		expect({ name, row: inTx }).toEqual({ name, row: WANT });
	}
});

test('no date is converted by hand in api', () => {
	const run = spawnSync(process.execPath, ['gates/arch/api-context-copies.ts'], {
		encoding: 'utf8'
	});
	expect(run.status).toBe(0);
	const dates = run.stderr
		.split('\n')
		.filter((l) => l.includes(': {'))
		.map((l) => `${l.slice(0, l.indexOf(':'))} ${JSON.parse(l.slice(l.indexOf(': ') + 2)).dates}`)
		.filter((l) => !l.endsWith(' 0'));
	expect(dates).toEqual([]);
});
