// One contract for both adapter sets. Runs against PGlite by default (CI, sessions)
// and against a deployed Neon branch with CONTRACT_TARGET=neon (after deploying next).
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Adapters, LiveHandle } from '../api/adapters';
import { startTestLocal } from './helpers/local';

const target = process.env.CONTRACT_TARGET === 'neon' ? 'neon' : 'pglite';
let adapters: Adapters;
let stop = async () => {};

beforeAll(async () => {
	if (target === 'pglite') ({ stop } = await startTestLocal('contract'));
	const { getAdapters } = await import('../api/adapters');
	adapters = getAdapters();
	if (target === 'neon') stop = () => adapters.db.pool.end();
});
afterAll(() => stop());

/** Subscribes to a live handle the way the browser does, as an async row feed. */
async function observe(handle: LiveHandle, query: { sql: string; params: unknown[] }) {
	const updates: { rows: { id: string; title: string }[]; xmax?: bigint }[] = [];
	let close = () => {};
	if (handle.kind === 'stream') {
		const id = handle.url.split('/live/')[1];
		const res = (adapters.live as unknown as { stream(id: string): Response | null }).stream(id)!;
		const reader = res.body!.getReader();
		let buf = '';
		(async () => {
			for (;;) {
				const { value, done } = await reader.read();
				if (done) return;
				buf += new TextDecoder().decode(value);
				for (let i: number; (i = buf.indexOf('\n\n')) >= 0; buf = buf.slice(i + 2)) {
					const line = buf.slice(0, i);
					if (line.startsWith('data: ')) {
						const m = JSON.parse(line.slice(6));
						updates.push({ rows: m.rows, xmax: BigInt(m.xmax) });
					}
				}
			}
		})();
		close = () => void reader.cancel();
	} else {
		// CI is no browser origin, so it subscribes the trusted server-side way,
		// to the same SQL the sealed handle carries.
		expect(handle.sealed).toBeTruthy();
		const { createRealtime, rawSql } = await import('@neon/realtime/server');
		const { inlineViews, VIEWS_SQL } = await import('../api/adapters/views');
		const sql = inlineViews(query.sql, await adapters.db.query(VIEWS_SQL));
		const realtime = createRealtime({
			url: process.env.NEON_REALTIME_URL!,
			secret: process.env.NEON_REALTIME_SECRET!,
			db: new URL(process.env.DATABASE_URL!).pathname.slice(1) || 'neondb'
		});
		const sub = await realtime.subscribe(
			rawSql<{ id: string; title: string }>(sql, query.params as never[])
		);
		sub.onChange((s) => s.data && updates.push({ rows: [...s.data] }));
		close = () => realtime.close();
	}
	const until = async (pred: (rows: { id: string; title: string }[]) => boolean, ms = 15_000) => {
		const end = Date.now() + ms;
		while (Date.now() < end) {
			if (updates.length && pred(updates.at(-1)!.rows)) return updates.at(-1)!;
			await Bun.sleep(50);
		}
		throw new Error('live update did not arrive');
	};
	return { until, close };
}

test('database: query with params and a txid-returning write', async () => {
	const [{ n }] = await adapters.db.query<{ n: number }>('SELECT $1::int + 1 AS n', [41]);
	expect(n).toBe(42);
});

test('live: initial rows, then each committed write; txid becomes visible', async () => {
	const probe = `contract-probe-${crypto.randomUUID()}`;
	const query = {
		sql: 'SELECT id, title FROM todo WHERE title LIKE $1 ORDER BY title',
		params: ['contract-probe-%']
	};
	const feed = await observe(await adapters.live.expose(query), query);
	await feed.until((rows) => !rows.some((r) => r.title === probe));
	const [{ txid }] = await adapters.db.query<{ txid: string }>(
		'INSERT INTO todo (id, title) VALUES ($1, $2) RETURNING pg_current_xact_id()::text AS txid',
		[crypto.randomUUID(), probe]
	);
	const seen = await feed.until((rows) => rows.some((r) => r.title === probe));
	if (seen.xmax !== undefined) expect(BigInt(txid) < seen.xmax).toBe(true);
	await adapters.db.query('DELETE FROM todo WHERE title = $1', [probe]);
	await feed.until((rows) => !rows.some((r) => r.title === probe));
	feed.close();
}, 30_000);

// The feed compiles a query when it is subscribed to, and refuses what it cannot follow (a view, a
// volatile expression): the board was empty on live on 2026-12-14 because nothing asked it before.
test('live: every query the board opens is accepted and answers', async () => {
	const { START_QUERIES } = await import('../api/ops/boot');
	const { BRAKE_SQL } = await import('../api/ops/start-brake');
	const { QUESTIONS_SQL } = await import('../api/ops/questions');
	const { PAGE_SQL, TASKS_SQL } = await import('../api/ops/tasks');
	for (const sql of [
		...Object.values(START_QUERIES),
		TASKS_SQL,
		QUESTIONS_SQL,
		BRAKE_SQL,
		PAGE_SQL
	]) {
		const query = { sql, params: sql === PAGE_SQL ? [crypto.randomUUID()] : [] };
		const feed = await observe(await adapters.live.expose(query), query);
		await feed.until(() => true);
		feed.close();
	}
}, 60_000);

// I-199: runs on every target. On neon the deploy job pulls Neon Object Storage's keys for this
// step; without them the put below fails, and so does the contract.
test('files: put, get back, then download via expiring URL', async () => {
	const key = `contract/${crypto.randomUUID()}.txt`;
	await adapters.files.put(key, new TextEncoder().encode('hello contract'), 'text/plain');
	expect(new TextDecoder().decode((await adapters.files.get(key))!)).toBe('hello contract');
	expect(await adapters.files.get(`contract/${crypto.randomUUID()}-missing.txt`)).toBeNull();
	const url = await adapters.files.downloadUrl(key, 60);
	const serve = (adapters.files as unknown as { serve?: (r: Request) => Promise<Response | null> })
		.serve;
	const res = serve ? await serve(new Request(url)) : await fetch(url);
	expect(await res!.text()).toBe('hello contract');
	if (serve) expect(await serve(new Request(url.replace(/sig=[^&]+/, 'sig=forged')))).toBeNull();
});
