// I-459: every feed is a connection for as long as its view is open, and a browser gives one host
// six over HTTP/1.1. The board had grown to six, so the next request never got an answer. Whatever a
// card shows beside its intent is one more kind of row in the one feed of facts.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compileModule } from 'svelte/compiler';
import { useLocal } from './helpers/local';

const { run, sql, actors } = useLocal('live-feeds');
const API = 'http://localhost:0';
const dir = mkdtempSync(join(import.meta.dir, '../node_modules/.cache-feeds-'));
const real = { fetch: globalThis.fetch, EventSource: globalThis.EventSource };

/** Every connection the views opened, as the browser counts them. */
class Feed {
	static open: Feed[] = [];
	onmessage?: (e: { data: string }) => void;
	onerror?: () => void;
	closed = false;
	constructor(readonly url: string) {
		Feed.open.push(this);
	}
	close() {
		this.closed = true;
	}
	say(rows: object[]) {
		this.onmessage?.({ data: JSON.stringify({ rows, xmax: '1' }) });
	}
}

type Views = {
	Board: new () => {
		start(): void;
		stop(): void;
		claims: { intent_id: string }[];
		prs: Record<number, { conflict: boolean }>;
		tasks: Record<string, { agent: string }>;
		questions: Record<string, { question: string }>;
		brake?: { on: boolean };
		error: string | null;
	};
	followIntent(intent: string, read: () => Promise<unknown>): () => void;
};
/** The browser's own module, with a network that only counts. */
async function views(): Promise<Views> {
	const names = readFileSync('src/lib/api.ts', 'utf8').match(/PUBLIC_[A-Z_]+/g)!;
	const stub = [...new Set([...names, 'PUBLIC_REALTIME_URL'])]
		.map((n) => `export const ${n} = ${JSON.stringify(API)};`)
		.join('\n');
	const built = await Bun.build({
		entrypoints: ['src/lib/intents.svelte.ts'],
		outdir: dir,
		target: 'browser',
		plugins: [
			{
				name: 'runes',
				setup(b) {
					b.onResolve({ filter: /^\$app\/env\/public$/ }, () => ({
						path: 'env',
						namespace: 'stub'
					}));
					b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: stub, loader: 'js' }));
					b.onLoad({ filter: /\.svelte\.ts$/ }, ({ path }) => {
						const js = new Bun.Transpiler({ loader: 'ts' }).transformSync(
							readFileSync(path, 'utf8')
						);
						return { contents: compileModule(js, { filename: path }).js.code, loader: 'js' };
					});
				}
			}
		]
	});
	return import(built.outputs[0]!.path);
}

beforeEach(() => {
	Feed.open = [];
	globalThis.EventSource = Feed as never;
	globalThis.fetch = (async (url: string | URL | Request) => {
		if (String(url).endsWith('/api/auth/token'))
			return Response.json({ token: `x.${btoa(JSON.stringify({ exp: 4e9 }))}.x` });
		const name = String(url).split('/api/op/')[1]!;
		return Response.json({
			kind: 'stream',
			url: `${API}/live/${name}`,
			expiresAt: Date.now() + 1e6
		});
	}) as never;
});
afterAll(() => {
	Object.assign(globalThis, real);
	rmSync(dir, { recursive: true, force: true });
});
const settled = () => Bun.sleep(50);

test('the board opens two feeds, its cards and the facts beside them; an intent page opens one', async () => {
	const { Board, followIntent } = await views();
	const board = new Board();
	board.start();
	await settled();
	expect(Feed.open.map((f) => f.url.split('/live/')[1])).toEqual([
		'intent.live',
		'intent.live_facts'
	]);
	// The page takes the board's place, and its feeds end with it.
	board.stop();
	await settled();
	expect(Feed.open.every((f) => f.closed)).toBe(true);

	Feed.open = [];
	const stop = followIntent('I-1', async () => {});
	await settled();
	expect(Feed.open.map((f) => f.url.split('/live/')[1])).toEqual(['intent.live_page']);
	stop();
	expect(Feed.open[0]!.closed).toBe(true);
});

test('no other op hands out a feed, so a new fact is a row and not a connection', async () => {
	const { ops } = await import('../api/ops');
	const feeds = ops.map((o) => o.name).filter((n) => /\.live(_|$)/.test(n));
	expect(feeds.sort()).toEqual(['intent.live', 'intent.live_facts', 'intent.live_page']);
	const boot = await run('app.boot');
	expect(Object.keys(boot.live).sort()).toEqual(['intent.live', 'intent.live_facts']);
});

test('the facts feed holds every fact in one shape, and the board sorts them', async () => {
	const { id } = await run('intent.create', { title: 'All facts', state: 'working' });
	await run('intent.claim', { intent: id }, actors.agent);
	await run('intent.ask', { intent: id, question: 'Which?' }, actors.agent);
	await run('intent.update', { intent: id, pr_number: 901 }, actors.agent);
	await sql("insert into pr_facts(pr_number,facts) values(901,'{\"conflict\":true}'),(902,'{}')");
	await sql(
		`insert into forge_outbox(key,kind,adapter,body,error) values('agent:'||$1||'#1','start','agents',
		 jsonb_build_object('kind','start','intent',$1::text,'agent','cloud-worker','n',1),'waiting')`,
		[id]
	);
	await run('agent.brake', { on: true });
	const { FACTS_SQL } = await import('../api/ops/facts');
	const rows = await sql(FACTS_SQL);
	expect(rows.map((r) => Object.keys(r))).toEqual(rows.map(() => ['intent', 'kind', 'data']));
	// A pull request of no intent is on no card, so nobody is sent it.
	expect(rows.map((r) => [r.kind, r.intent]).sort()).toEqual([
		['brake', null],
		['claim', id],
		['pr', id],
		['question', id],
		['task', id]
	]);
	// The limits of the feed: one statement under 32 KiB, no view, no clock.
	expect(FACTS_SQL.length).toBeLessThan(32 * 1024);
	expect(FACTS_SQL).not.toMatch(
		/;|\bdelivery\.|\b(now|random|clock_timestamp|statement_timestamp)\b/i
	);
	// The whole session id stays on the server.
	expect(FACTS_SQL).not.toMatch(/\bAS holder\b|c\.holder,/);

	const { Board } = await views();
	const board = new Board();
	board.start();
	await settled();
	Feed.open[1]!.say([...rows, { intent: id, kind: 'a later fact', data: {} }]);
	expect(board.claims).toMatchObject([{ intent_id: id, agent: 'Claude Code' }]);
	expect(board.prs[901]).toEqual({ conflict: true });
	expect(board.tasks[id]).toMatchObject({ agent: 'cloud-worker', error: 'waiting' });
	expect(board.questions[id]).toMatchObject({ question: 'Which?' });
	expect(board.brake).toMatchObject({ on: true });
	board.stop();
});

test('who may read the facts is who could read each of them before', async () => {
	const { declared } = await import('../api/access');
	const caps = declared();
	expect(caps['intent.live_facts']!.groups).toEqual(caps['intent.live']!.groups);
	expect(caps['intent.live_facts']!.offered).toBe(false);
	await expect(run('intent.live_facts', {}, actors.traveler)).rejects.toThrow('forbidden');
	expect((await run('app.boot', {}, actors.traveler)).live).toEqual({});
});
