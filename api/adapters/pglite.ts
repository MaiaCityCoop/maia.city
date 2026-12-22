// Local dev, cloud sessions, CI: PGlite in-process, exposed over the Postgres
// wire protocol so pg, Better Auth and the migrator run unchanged.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import pg from 'pg';
import type { PGlite } from '@electric-sql/pglite';
import type { LiveNamespace } from '@electric-sql/pglite/live';
import type { Adapters, FileStore, LiveQueries, LiveQuery } from './types';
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

/** Files in a folder; downloads through HMAC-signed, expiring URLs. */
function diskFiles(
	root: string,
	apiUrl: string
): FileStore & { serve(req: Request): Promise<Response | null> } {
	const signingKey = randomBytes(32);
	const sign = (key: string, exp: number) =>
		createHmac('sha256', signingKey).update(`${key}\n${exp}`).digest('base64url');
	const pathFor = (key: string) => {
		const p = normalize(join(root, key));
		if (!p.startsWith(normalize(root))) throw new Error('bad key');
		return p;
	};
	return {
		async put(key, body, contentType) {
			const p = pathFor(key);
			await mkdir(dirname(p), { recursive: true });
			await writeFile(p, body);
			await writeFile(`${p}.type`, contentType);
		},
		async get(key) {
			try {
				return new Uint8Array(await readFile(pathFor(key)));
			} catch {
				return null;
			}
		},
		async downloadUrl(key, expiresIn) {
			const exp = Math.floor(Date.now() / 1000) + expiresIn;
			return `${apiUrl}/files/${encodeURIComponent(key)}?exp=${exp}&sig=${sign(key, exp)}`;
		},
		async serve(req) {
			const url = new URL(req.url);
			const key = decodeURIComponent(url.pathname.replace(/^\/files\//, ''));
			const exp = Number(url.searchParams.get('exp'));
			const sig = Buffer.from(url.searchParams.get('sig') ?? '');
			const want = Buffer.from(sign(key, exp));
			if (
				!exp ||
				exp < Date.now() / 1000 ||
				sig.length !== want.length ||
				!timingSafeEqual(sig, want)
			)
				return null;
			try {
				const p = pathFor(key);
				const type = await readFile(`${p}.type`, 'utf8').catch(() => 'application/octet-stream');
				return new Response(await readFile(p), { headers: { 'content-type': type } });
			} catch {
				return null;
			}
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
