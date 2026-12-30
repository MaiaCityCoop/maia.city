// Local dev, cloud sessions, CI: PGlite in-process, exposed over the Postgres
// wire protocol so pg, Better Auth and the migrator run unchanged.
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import type { PGlite } from '@electric-sql/pglite';
import type { LiveNamespace } from '@electric-sql/pglite/live';
import type { Adapters, LiveQueries, LiveQuery } from './types';
import { diskFiles } from './disk';
import { pgDatabase, timestampParsers } from './pg';

type LivePGlite = PGlite & { live: LiveNamespace };

/** Live queries: the API keeps the SQL, the browser streams results (SSE). */
function pgliteLive(
	pglite: LivePGlite,
	apiUrl: string
): LiveQueries & {
	stream(id: string): Response | null;
} {
	const registry = new Map<string, LiveQuery & { expiresAt: number }>();
	const ttl = 10 * 60_000;

	return {
		async expose(query) {
			// The id is a bearer capability, like a sealed query: unguessable and short-lived.
			const id = randomBytes(24).toString('base64url');
			const expiresAt = Date.now() + ttl;
			registry.set(id, { ...query, expiresAt });
			return { kind: 'stream', url: `${apiUrl}/live/${id}`, expiresAt };
		},
		stream(id) {
			const q = registry.get(id);
			if (!q || q.expiresAt < Date.now()) return null;
			const encoder = new TextEncoder();
			let stop: (() => Promise<void>) | undefined;
			let ping: ReturnType<typeof setInterval> | undefined;
			const body = new ReadableStream<Uint8Array>({
				async start(controller) {
					const send = async (rows: unknown[]) => {
						// Every txid below xmax has committed, so the client can confirm its own writes.
						const { rows: s } = await pglite.query<{ x: string }>(
							'SELECT pg_snapshot_xmax(pg_current_snapshot())::text AS x'
						);
						controller.enqueue(
							encoder.encode(`data: ${JSON.stringify({ rows, xmax: s[0].x })}\n\n`)
						);
					};
					const live = await pglite.live.query(
						q.sql,
						q.params as never[],
						(r) => void send(r.rows)
					);
					stop = live.unsubscribe;
					await send(live.initialResults.rows);
					ping = setInterval(() => controller.enqueue(encoder.encode(': ping\n\n')), 25_000);
				},
				async cancel() {
					clearInterval(ping);
					await stop?.();
				}
			});
			return new Response(body, {
				headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }
			});
		}
	};
}

export function pgliteAdapters(opts: {
	pglite: LivePGlite;
	databaseUrl: string;
	apiUrl: string;
	filesDir: string;
}): Adapters {
	const { pool } = pgDatabase(new pg.Pool({ connectionString: opts.databaseUrl, max: 4 }));
	return {
		// Ops query the instance directly so its live queries see every write, with pg's timestamp
		// parsers: a row has one shape everywhere;
		// the socket pool serves Better Auth and the migrator.
		db: {
			pool,
			query: async (sql, params) =>
				(await opts.pglite.query(sql, params as never[], { parsers: timestampParsers }))
					.rows as never,
			// PGlite runs one transaction at a time; other queries wait until it ends.
			transaction: (fn) =>
				opts.pglite.transaction((tx) =>
					fn({
						query: async (sql, params) =>
							(await tx.query(sql, params as never[], { parsers: timestampParsers })).rows as never
					})
				)
		},
		live: pgliteLive(opts.pglite, opts.apiUrl),
		files: diskFiles(opts.filesDir, opts.apiUrl)
	};
}
