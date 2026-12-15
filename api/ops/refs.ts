// What product ops that write and link rows share: the txid a write answers with (live queries wait
// for it), a bounded title, and the one way two entities are linked (the ref table, e.g. an
// artifact's 'author').
import * as z from 'zod';
import type { OpContext } from './registry';

export const TXID = 'pg_current_xact_id()::text AS txid';
export type Write = { id: string; txid: string };
export const title = (max: number) => z.string().trim().min(1).max(max);

/** Links two entities; harmless if the link exists. Returns the txid. */
export async function link(ctx: OpContext, from: string, rel: string, to: string) {
	const [row] = await ctx.db.query<{ txid: string }>(
		`INSERT INTO ref (from_id, rel, to_id, position)
		 VALUES ($1, $2, $3, (SELECT coalesce(max(position), 0) + 1 FROM ref WHERE from_id = $1 AND rel = $2))
		 ON CONFLICT DO NOTHING RETURNING ${TXID}`,
		[from, rel, to]
	);
	if (row) return row.txid;
	const [now] = await ctx.db.query<{ txid: string }>(`SELECT ${TXID}`);
	return now.txid;
}
