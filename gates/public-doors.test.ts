// G (I-308) Every door from outside is bounded before it does work, and webhooks are verified one
// way. Jobs are public (Neon's schedule sends no secret) and read third parties, so each job path
// runs no oftener than its least interval: a call sooner answers 429 with nothing done. One body
// limit holds for every route, before any webhook reads its body. One verifier (api/inbound.ts)
// takes every webhook: its duplicate key only from what the provider signed, a signed time within
// one window, each key once in one table kept longer than the window. Whoever acts for a door
// from outside is built by one systemPrincipal(): no route writes a principal by hand. I-335: each
// is in the groups api/access/groups.json declares for its id, and an undeclared one in none.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { createHmac } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SECRET = 'test-public-doors-secret';
const read = (f: string) => readFileSync(f, 'utf8');
const files = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
	});
const API = files('api');
let sql: (q: string, p?: unknown[]) => Promise<Record<string, unknown>[]>;
let app: { request: (path: string, init?: RequestInit) => Promise<Response> };
const fixture = useLocal('public-doors', { env: { MAIA_GITHUB_WEBHOOK_SECRET: SECRET } });
const asked: number[][] = [];

beforeAll(async () => {
	sql = fixture.sql;
	app = (await import('../api/index')).app as never;
	(await import('../api/forge')).setForge({
		check: async () => {},
		pulls: async (numbers) => {
			asked.push(numbers);
			return {};
		},
		dispatch: async () => {}
	});
});
afterAll(async () => {
	(await import('../api/forge')).setForge(null);
});

test('a job called again before its interval answers 429 and asks no third party', async () => {
	const { MIN_INTERVAL_S } = await import('../api/ops/job-runs');
	const { jobs } = await import('../api/routes/jobs');
	// Every job route has its interval; every path Neon's schedule calls is one of them.
	const routes = [...new Set(jobs.routes.filter((r) => r.path !== '/*').map((r) => r.path))];
	expect(routes.map((p) => `/jobs${p}`).filter((p) => !(p in MIN_INTERVAL_S))).toEqual([]);
	for (const m of read('neon.ts').matchAll(/functionPath: '([^']+)'/g))
		expect(MIN_INTERVAL_S[m[1]!]).toBeGreaterThan(0);
	asked.length = 0;
	const first = await app.request('/jobs/pr-facts', { method: 'POST' });
	expect(first.status).toBe(200);
	const calls = asked.length;
	for (let i = 0; i < 5; i++) {
		const again = await app.request('/jobs/pr-facts', { method: 'POST' });
		expect(again.status).toBe(429);
		expect(await again.json()).toEqual({ error: 'too_soon' });
	}
	expect(asked.length).toBe(calls);
	// Once its interval has passed, it runs again.
	await sql(`UPDATE job_slot SET at = at - interval '1 hour'`);
	expect((await app.request('/jobs/pr-facts', { method: 'POST' })).status).toBe(200);
});

test('one body limit, for every route, before a webhook reads its body', async () => {
	const { BODY_LIMIT } = await import('../api/index');
	const uses = API.flatMap((f) => [...read(f).matchAll(/\bbodyLimit\(/g)].map(() => f));
	expect(uses).toEqual(['api/index.ts']);
	const big = 'x'.repeat(BODY_LIMIT + 1);
	for (const path of ['/webhooks/github', '/webhooks/polar', '/webhooks/zernio', '/api/op/x'])
		expect((await app.request(path, { method: 'POST', body: big })).status).toBe(413);
});

test('every webhook goes through the one verifier, and no route reads an unsigned key', () => {
	// I-335: each route is the one webhook() factory (api/routes/webhook.ts): verifyInbound first, at
	// the door (api/ops/index.ts verifyAs), then the provider's op, which applies it once.
	const routes = ['github', 'zernio', 'polar', 'postmark'].map((p) => `api/routes/${p}.ts`);
	for (const f of [...routes, 'api/routes/webhook.ts'])
		expect(read(f), f).not.toMatch(/c\.req\.(text|json|arrayBuffer)\(/);
	for (const f of routes) expect(read(f), f).toContain('webhook({');
	expect(read('api/routes/webhook.ts')).toContain('verifyAs(');
	expect(read('api/ops/index.ts')).toContain('verifyInbound(');
	const applies = read('api/ops/webhooks.ts').split("webhook(\n\t\t'webhook.").slice(1);
	expect(applies.length).toBe(5);
	for (const op of applies) expect(op, op.slice(0, 30)).toContain('once(');
	// The signature checks and the duplicate rule are called from api/inbound.ts only (its table's
	// statements live in api/ops/inbound-delivery.ts, as every query is an op's).
	const home = ['api/inbound.ts', 'api/ops/inbound-delivery.ts'];
	const callers = API.filter((f) => !home.includes(f)).filter((f) =>
		/\b(verifyGithub|verifySignature|verifyWebhook|claimDelivery|forgetDelivery)\(|isPostmark\(|\b(github|inbound)_delivery\b|\bcontent_zernio_event\b/.test(
			read(f).replace(
				/export function (verifyGithub|verifySignature|verifyWebhook|isPostmark)\(/g,
				''
			)
		)
	);
	expect(callers).toEqual([]);
	expect(API.filter((f) => /x-github-delivery/i.test(read(f)))).toEqual([]);
});

test("GitHub's key is its signed body: a new delivery id cannot apply the same body twice", async () => {
	const body = JSON.stringify({
		action: 'completed',
		check_run: { head_sha: 'z', pull_requests: [] }
	});
	const sig = `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`;
	const send = (id: string) =>
		app.request('/webhooks/github', {
			method: 'POST',
			headers: {
				'x-github-event': 'check_run',
				'x-github-delivery': id,
				'x-hub-signature-256': sig
			},
			body
		});
	expect(await (await send('one')).json()).not.toEqual({ duplicate: true });
	expect(await (await send('two')).json()).toEqual({ duplicate: true });
	const rows = await sql(`SELECT provider FROM inbound_delivery`);
	expect(rows).toEqual([{ provider: 'github' }]);
});

test('a signed time outside the one window is refused; a key is kept far longer than it', async () => {
	const { verifyInbound, WINDOW_S, KEEP_DAYS } = await import('../api/inbound');
	expect(KEEP_DAYS * 86_400).toBeGreaterThan(WINDOW_S * 100);
	const ops = await import('../api/ops');
	const ctx = ops.contextFor(ops.SYSTEMS.polar);
	await sql(
		`INSERT INTO billing_webhook (url, polar_id, secret, events, updated_at)
		 VALUES ('http://localhost:0/webhooks/polar', 'wh_doors', 'whsec_doors', '[]', now())`
	);
	const body = '{"type":"order.paid"}';
	const at = (s: number) => {
		const ts = String(s);
		const mac = createHmac('sha256', Buffer.from('whsec_doors', 'utf8'))
			.update(`m1.${ts}.${body}`)
			.digest('base64');
		return new Request('http://x/webhooks/polar', {
			method: 'POST',
			headers: { 'webhook-id': 'm1', 'webhook-timestamp': ts, 'webhook-signature': `v1,${mac}` },
			body
		});
	};
	const now = Math.floor(Date.now() / 1000);
	expect(await verifyInbound(ctx, 'polar', at(now))).toMatchObject({ id: 'm1', body });
	expect(await verifyInbound(ctx, 'polar', at(now - WINDOW_S - 60))).toBeNull();
});

test('no principal is built by hand: every door acts as one systemPrincipal, in its declared groups', async () => {
	const hand = API.filter((f) => f !== 'api/principal.ts').filter((f) =>
		/role: '(traveler|admin|system)',\s*liveRole:/.test(read(f))
	);
	expect(hand).toEqual([]);
	const { systemPrincipal } = await import('../api/principal');
	const { groupsOf } = await import('../api/access');
	expect(groupsOf(systemPrincipal('github', 'GitHub'))).toEqual(['webhook-github']);
	expect(groupsOf(systemPrincipal('undeclared', 'Nobody'))).toEqual([]);
});
