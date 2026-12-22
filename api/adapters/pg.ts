import pg from 'pg';
import type { Database } from './types';
import { log } from '../log';

/**
 * The one shape of a timestamp in a row: the ISO string the API answers (Date#toISOString),
 * whichever executor ran the query. pg's own parser reads the text (timestamp as local time, as it
 * always has), then the value is written as ISO; arrays element by element, infinity as pg gives it.
 */
const toIso = (v: unknown): unknown =>
	Array.isArray(v) ? v.map(toIso) : v && typeof v === 'object' ? (v as Date).toISOString() : v;
const TIMESTAMPS = [1114, 1184, 1115, 1185] as const; // timestamp, timestamptz and their arrays
export const timestampParsers: Record<number, (text: string) => unknown> = Object.fromEntries(
	TIMESTAMPS.map((oid) => {
		const parse = pg.types.getTypeParser(oid as never, 'text') as (text: string) => unknown;
		return [oid, (text: string) => toIso(parse(text))];
	})
);

/** pg's parsers with the timestamp ones above: given per query, so the shared pool keeps pg's defaults. */
const types = {
	getTypeParser: (oid: number, format?: 'text' | 'binary') =>
		timestampParsers[oid] ?? pg.types.getTypeParser(oid, format)
} as pg.CustomTypesConfig;

type Run = (q: pg.QueryConfig) => Promise<pg.QueryResult>;
const rows =
	(run: Run): Database['query'] =>
	async (text, values) =>
		(await run({ text, values, types })).rows as never;

export function pgDatabase(pool: pg.Pool): Database {
	// Keep an idle disconnect from crashing the process (what attachDatabasePool does on Neon).
	pool.on('error', (err) => log('error', 'pg.idle_client_error', { error: err }));
	return {
		pool,
		query: rows((q) => pool.query(q)),
		async transaction(fn) {
			const client = await pool.connect();
			try {
				await client.query('BEGIN');
				const out = await fn({ query: rows((q) => client.query(q)) });
				await client.query('COMMIT');
				return out;
			} catch (e) {
				await client.query('ROLLBACK');
				throw e;
			} finally {
				client.release();
			}
		}
	};
}
