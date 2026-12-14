// G (I-132) CI registers Zernio's webhook: no dashboard step. The live deploy (I-299: a step of its
// own job, not a workflow on every Deploy run) makes sure exactly one Zernio webhook points at the live API's /webhooks/zernio, for
// the post events, signed with the GitHub secret ZERNIO_WEBHOOK_SECRET. It uses Zernio's v1
// webhook settings, the variant where we supply the secret (v2 generates its own). It is
// idempotent: it lists first, creates only when none is ours, updates when the URL, events, secret
// or active flag differ, and removes duplicates. A test delivery proves Zernio's signature matches
// what api/zernio.ts checks. The secret is never printed. Nothing here reaches Zernio: a stub
// stands in for it.
import { beforeAll, expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { LIVE_API_URL, ZERNIO_WEBHOOK_URL } from '../api/urls';
import {
	WEBHOOK_EVENTS,
	WEBHOOK_NAME,
	ensureWebhook,
	planWebhook,
	type ZernioWebhook
} from '../scripts/zernio-webhook';
import { useLocal } from '../test/helpers/local';

const SECRET = 'gate-secret-0123456789abcdef';
const URL_LIVE = `${LIVE_API_URL}/webhooks/zernio`;
const want = { url: URL_LIVE, events: [...WEBHOOK_EVENTS], secret: SECRET };
const ours = (over: Partial<ZernioWebhook> = {}): ZernioWebhook => ({
	_id: 'wh-1',
	name: WEBHOOK_NAME,
	url: URL_LIVE,
	events: [...WEBHOOK_EVENTS],
	secret: SECRET,
	isActive: true,
	...over
});

test('the webhook is the live API function, for the post events', () => {
	expect(ZERNIO_WEBHOOK_URL).toBe(URL_LIVE);
	// The app's config uses the same address.
	expect(appConfig.zernio.webhookUrl).toBe(URL_LIVE);
	expect(readFileSync(new URL('../scripts/zernio-webhook.ts', import.meta.url), 'utf8')).toContain(
		'url: ZERNIO_WEBHOOK_URL'
	);
	expect(URL_LIVE).not.toContain('://maia.city');
	for (const e of ['post.scheduled', 'post.published', 'post.failed', 'post.partial'])
		expect([...WEBHOOK_EVENTS] as string[]).toContain(e);
	expect(WEBHOOK_EVENTS.some((e) => e.startsWith('post.platform.'))).toBe(true);
	expect(WEBHOOK_EVENTS.every((e) => e.startsWith('post.'))).toBe(true);
});

test('the plan: create when none is ours, nothing when equal, update on drift, drop duplicates', () => {
	const other = ours({
		_id: 'wh-other',
		name: 'someone else',
		url: 'https://example.invalid/hook'
	});
	expect(planWebhook([other], want)).toEqual({ create: true, update: null, remove: [] });
	expect(planWebhook([ours(), other], want)).toEqual({ create: false, update: null, remove: [] });
	for (const drift of [
		{ url: 'https://maia.city/webhooks/zernio' },
		{ events: ['post.published'] },
		{ secret: 'old-secret' },
		{ isActive: false }
	])
		expect(planWebhook([ours(drift)], want)).toEqual({
			create: false,
			update: 'wh-1',
			remove: []
		});
	// Ours by name or by URL; the first is kept, the rest go. Someone else's is never touched.
	const twin = ours({ _id: 'wh-2', name: 'maia.city old' });
	expect(planWebhook([ours(), twin, other], want)).toEqual({
		create: false,
		update: null,
		remove: ['wh-2']
	});
});

/** A stub of Zernio's v1 webhook settings, logs and test fire; it signs like Zernio does. */
function stubZernio(initial: ZernioWebhook[], endpoint: (body: string, sig: string) => number) {
	const hooks = initial.map((h) => ({ ...h }));
	const calls: { method: string; path: string; key: string | null; body: string }[] = [];
	const logs: {
		webhookId: string;
		event: string;
		statusCode: number;
		test: boolean;
		createdAt: string;
	}[] = [];
	let n = hooks.length;
	const fetchStub = async (url: string | URL | Request, init: RequestInit = {}) => {
		const u = new URL(String(url));
		const method = init.method ?? 'GET';
		const body = init.body ? String(init.body) : '';
		calls.push({
			method,
			path: u.pathname,
			key: new Headers(init.headers).get('idempotency-key'),
			body
		});
		expect(new Headers(init.headers).get('authorization')).toBe('Bearer zernio-test-key');
		const json = (b: unknown, status = 200) => Response.json(b, { status });
		const input = body ? JSON.parse(body) : {};
		if (u.pathname.endsWith('/webhooks/settings')) {
			if (method === 'GET') return json({ webhooks: hooks });
			if (method === 'POST') {
				const hook = { _id: `wh-new-${++n}`, isActive: true, ...input };
				hooks.push(hook);
				return json({ success: true, webhook: hook });
			}
			if (method === 'PUT') {
				const hook = hooks.find((h) => h._id === input.webhookId)!;
				Object.assign(hook, input);
				delete (hook as Record<string, unknown>).webhookId;
				return json({ success: true, webhook: hook });
			}
			if (method === 'DELETE') {
				const id = u.searchParams.get('webhookId');
				hooks.splice(
					hooks.findIndex((h) => h._id === id),
					1
				);
				return json({ success: true });
			}
		}
		if (u.pathname.endsWith('/webhooks/test')) {
			const hook = hooks.find((h) => h._id === input.webhookId)!;
			const payload = JSON.stringify({ id: 'evt-test', event: 'webhook.test', test: true });
			const sig = createHmac('sha256', hook.secret ?? '')
				.update(payload)
				.digest('hex');
			logs.unshift({
				createdAt: new Date().toISOString(),
				webhookId: hook._id,
				event: 'webhook.test',
				statusCode: endpoint(payload, sig),
				test: true
			});
			return json({ success: true, message: 'sent' });
		}
		if (u.pathname.endsWith('/webhooks/logs'))
			return json({ logs: logs.filter((l) => l.webhookId === u.searchParams.get('webhookId')) });
		return json({ error: 'not found' }, 404);
	};
	return { hooks, calls, fetch: fetchStub as typeof fetch };
}

// api/zernio.ts and api/config.ts load inside a running local API, as in every environment.
let verifySignature: (secret: string, body: string, header: string | null) => boolean;
let appConfig: any;
useLocal('gate-zernio-webhook');
beforeAll(async () => {
	({ verifySignature } = await import('../api/zernio'));
	({ config: appConfig } = await import('../api/config'));
});

/** Our live endpoint, as api/zernio.ts judges it. */
const live = (body: string, sig: string) => (verifySignature(SECRET, body, sig) ? 200 : 401);
const run = (z: ReturnType<typeof stubZernio>, log: (s: string) => void = () => {}) =>
	ensureWebhook({
		apiKey: 'zernio-test-key',
		secret: SECRET,
		url: URL_LIVE,
		base: 'https://zernio.invalid/api/v1',
		fetch: z.fetch,
		log,
		sleep: async () => {}
	});

test('a first run creates one webhook with our secret; a second run changes nothing', async () => {
	const z = stubZernio([], live);
	const first = await run(z);
	expect(first).toMatchObject({ action: 'created', delivered: 200 });
	expect(z.hooks).toHaveLength(1);
	expect(z.hooks[0]).toMatchObject({ url: URL_LIVE, secret: SECRET, name: WEBHOOK_NAME });
	expect(z.hooks[0].events).toEqual([...WEBHOOK_EVENTS]);
	const created = z.calls.find((c) => c.method === 'POST' && c.path.endsWith('/settings'));
	expect(created?.key).toBeTruthy();
	expect(created?.key).not.toContain(SECRET);

	const writes = () => z.calls.filter((c) => /POST|PUT|DELETE/.test(c.method)).length;
	const before = writes();
	const second = await run(z);
	expect(second).toMatchObject({ action: 'unchanged', delivered: 200 });
	expect(z.hooks).toHaveLength(1);
	// Only the test fire writes on a second run.
	expect(writes() - before).toBe(1);
});

test('drift is updated in place and a duplicate is removed', async () => {
	const z = stubZernio(
		[ours({ secret: 'old', url: 'https://maia.city/webhooks/zernio' }), ours({ _id: 'wh-2' })],
		live
	);
	expect(await run(z)).toMatchObject({ action: 'updated', removed: ['wh-2'], delivered: 200 });
	expect(z.hooks).toEqual([
		expect.objectContaining({ _id: 'wh-1', url: URL_LIVE, secret: SECRET })
	]);
});

test("Zernio's signature must be what api/zernio.ts accepts, or the run fails", async () => {
	// An endpoint with another secret refuses Zernio's test delivery: that is a failed run.
	const wrong = (body: string, sig: string) =>
		verifySignature('another-secret', body, sig) ? 200 : 401;
	await expect(run(stubZernio([ours()], wrong))).rejects.toThrow('test delivery answered 401');
});

test('the secret is never printed, not even on failure', async () => {
	const lines: string[] = [];
	const z = stubZernio([ours({ secret: 'old-secret-zz9' })], live);
	await run(z, (s) => lines.push(s));
	await run(
		stubZernio([], () => 500),
		(s) => lines.push(s)
	).catch((e: Error) => lines.push(e.message));
	expect(lines.length).toBeGreaterThan(0);
	expect(lines.join('\n')).not.toContain(SECRET);
	expect(lines.join('\n')).not.toContain('old-secret-zz9');
});

test('the live deploy runs it once the API is deployed, with the secrets as env only', () => {
	const host = readFileSync('delivery/deploy-host.ts', 'utf8');
	const step = host.indexOf("'scripts/zernio-webhook.ts'");
	const ready = host.indexOf('verifyApi(plan, env, read(active))');
	expect(ready).toBeGreaterThan(0);
	expect(step).toBeGreaterThan(ready);
	expect(host.match(/'scripts\/zernio-webhook\.ts'/g)).toHaveLength(1);
	// The site is published in one place. On live that and Zernio's check both come after the new
	// API answered and the signature was confirmed again, and the job needs both to succeed.
	expect(host.match(/git\(\['push'/g)).toHaveLength(1);
	const start = host.indexOf('if (live) {', step);
	const order = host.slice(start, host.indexOf('} else {', start));
	expect(order.match(/await [^;]+;/g)).toEqual([
		'await deployApi();',
		'await confirm();',
		'await together(publishSite(), checkZernio());'
	]);
	expect(host.match(/checkZernio\(\)/g)).toHaveLength(1);
	expect(host.match(/publishSite\(\)/g)).toHaveLength(2); // here, and on next
	const deployApi = host.slice(
		host.indexOf('const deployApi ='),
		host.indexOf('const checkZernio =')
	);
	expect(deployApi).toContain('await untilReady((active) => verifyApi(plan, env, read(active))');
	expect(host).toMatch(
		/for \(const part of await Promise\.allSettled\(work\)\)\s*if \(part\.status === 'rejected'\) throw part\.reason;/
	);
	expect(start).toBeLessThan(host.indexOf('verifyDeployment(plan, env, read(active))'));
	expect(host.slice(step, host.indexOf('};', step))).toMatch(
		/ZERNIO_API_KEY: secrets.ZERNIO_API_KEY,[\s\S]*ZERNIO_WEBHOOK_SECRET: secrets.ZERNIO_WEBHOOK_SECRET/
	);
	expect(host).toContain("['--no-env-file', 'scripts/zernio-webhook.ts']");
	expect(host).toContain('timeout: 240000');
});
