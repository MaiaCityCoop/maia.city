// G (I-128) Content 3: an approved post goes out through Zernio and its state comes back. Only a post
// a person approved is sent, keyed by its id so a retry never posts twice; Zernio schedules it;
// reschedule and cancel go through Zernio; a verified webhook or the reconcile poll sets posted,
// failed and the live URL, which becomes an artifact the post points at. I-264: the post's state
// from approval on is its post actor's, read through stories' one view of posts. ZERNIO_API_KEY reaches the
// live environment only: everywhere else the publisher is a fake that cannot publish, and nothing
// here may reach zernio.com. The real client speaks API v2, checked against a stub here.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { createHmac } from 'node:crypto';

import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';
import { runtime, TARGETS } from '../scripts/deploy';
/** What the deploy hands the function, each secret set to <env>-test-<its name on the function>. */
const sampleRuntime = (env: 'live' | 'next') =>
	runtime(
		env,
		Object.fromEntries(
			Object.entries(TARGETS[env].secrets).map(([n, s]) => [s, `${env}-test-${n}`])
		)
	);

let zernio: any;
let app: any;
let POSTS = '';
const person: User = { id: 'u-sam', name: 'Sam', role: 'admin', liveRole: 'admin', agent: false };
const agent: User = { ...person, agent: true, session: 'mcp-content' };
const SECRET = 'test-webhook-secret';
const outgoing: string[] = [];
/** Nothing in this file may reach a third party: every egress call is recorded and refused. */
const guard = async (url: URL) => {
	outgoing.push(url.href);
	throw new Error(`no network in this gate: ${url.href}`);
};

beforeAll(() => {
	delete process.env.ZERNIO_API_KEY;
	process.env.ZERNIO_WEBHOOK_SECRET = SECRET;
	// Nothing in this file may reach Zernio: any call to it fails the test.
	useNetwork(guard);
});
const { provide, run, sql } = useLocal('gate-content-publish', { as: agent });
beforeAll(async () => {
	zernio = await import('../api/zernio');
	app = (await import('../api/index')).app;
	({ POSTS } = await import('../api/ops/content'));
});
afterAll(() => {
	useNetwork(null);
});

/** A story with one X text post, drafted by an agent, submitted, and approved by a person. */
async function approvedPost(text: string, scheduled_at: string | null = '2027-01-15T10:00:00Z') {
	const { id: story } = await run('stories.create_story', { title: `Story ${text}` });
	const { id: post } = await run('stories.draft', {
		story,
		platform: 'x',
		type: 'text',
		content: { text },
		...(scheduled_at ? { scheduled_at } : {})
	});
	await run('stories.submit', { post });
	await run('stories.approve', { post }, person);
	return post as string;
}
const row = async (id: string) =>
	(
		await sql(
			`SELECT state, external_id, url, error, artifact_id, scheduled_at FROM ${POSTS} WHERE id = $1`,
			[id]
		)
	)[0];
const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('hex');
const webhook = (body: string, signature: string | null) =>
	app.request('/webhooks/zernio', {
		method: 'POST',
		headers: signature ? { 'x-zernio-signature': signature } : {},
		body
	});

test('without the live key the publisher is the fake, and it never reaches Zernio', async () => {
	expect(zernio.getPublisher().real).toBe(false);
	await approvedPost('Day 1: the fake takes this.');
	expect(outgoing).toEqual([]);
	// Only live is given the key and the webhook secret.
	for (const name of ['ZERNIO_API_KEY', 'ZERNIO_WEBHOOK_SECRET']) {
		expect(sampleRuntime('next')[name]).toBeUndefined();
		expect(sampleRuntime('live')[name]).toBe('live-test-' + name);
	}
	// Zernio calls the live API function, never the static site at maia.city.
	const { config, LIVE_API_URL } = await import('../api/config');
	expect(config.zernio.webhookUrl).toBe(`${LIVE_API_URL}/webhooks/zernio`);
	expect(config.zernio.baseUrl).toBe('https://api.zernio.com/v2');
});

test('only an approved post is sent, once, scheduled at Zernio', async () => {
	const fake = zernio.fakePublisher();
	provide('publisher', fake);
	const { id: story } = await run('stories.create_story', { title: 'Not approved' });
	const { id: draft } = await run('stories.draft', {
		story,
		platform: 'x',
		type: 'text',
		content: { text: 'Still a draft.' }
	});
	await expect(run('stories.publish', { post: draft })).rejects.toThrow('wrong_state: draft');

	const post = await approvedPost('Day 2: scheduled through Zernio.');
	const out = await run('stories.publish', { post });
	expect(out.state).toBe('scheduled');
	const r = await row(post);
	expect(r.state).toBe('scheduled');
	expect(fake.posts.get(r.external_id)).toMatchObject({
		key: post,
		text: 'Day 2: scheduled through Zernio.',
		platform: 'twitter',
		scheduledFor: '2027-01-15T10:00:00.000Z'
	});
	// Sent twice: refused here, and the key keeps Zernio to one post either way.
	await expect(run('stories.publish', { post })).rejects.toThrow('wrong_state: scheduled');
	await fake.publish({ ...fake.posts.get(r.external_id), key: post });
	expect(fake.posts.size).toBe(1);
});

test('reschedule and cancel go through Zernio', async () => {
	const fake = zernio.fakePublisher();
	provide('publisher', fake);
	const post = await approvedPost('Day 3: moved, then taken back.');
	await run('stories.publish', { post });
	const id = (await row(post)).external_id;
	await run('stories.reschedule', { post, scheduled_at: '2027-02-01T09:30:00+01:00' });
	expect(fake.posts.get(id).scheduledFor).toBe('2027-02-01T08:30:00.000Z');
	expect(new Date((await row(post)).scheduled_at).toISOString()).toBe('2027-02-01T08:30:00.000Z');
	await run('stories.cancel', { post });
	expect(fake.posts.get(id).status).toBe('cancelled');
	expect(await row(post)).toMatchObject({ state: 'approved', external_id: null });
});

test('a signed webhook sets posted and links the URL as an artifact; others change nothing', async () => {
	const fake = zernio.fakePublisher();
	provide('publisher', fake);
	const post = await approvedPost('Day 4: it went out.');
	await run('stories.publish', { post });
	const externalId = (await row(post)).external_id;
	const url = 'https://x.com/maiacity/status/1';
	const body = JSON.stringify({
		id: 'evt-1',
		event: 'post.published',
		timestamp: '2027-01-15T10:00:05Z',
		post: {
			id: externalId,
			status: 'published',
			scheduledFor: '2027-01-15T10:00:00Z',
			platforms: [{ platform: 'twitter', status: 'published', platformPostUrl: url }]
		}
	});
	expect((await webhook(body, null)).status).toBe(401);
	expect((await webhook(body, sign('something else'))).status).toBe(401);
	expect((await row(post)).state).toBe('scheduled');

	expect((await webhook(body, sign(body))).status).toBe(200);
	const r = await row(post);
	expect(r).toMatchObject({ state: 'posted', url });
	const [artifact] = await sql('SELECT url FROM artifact WHERE id = $1', [r.artifact_id]);
	expect(artifact.url).toBe(url);
	// The same event again (a redelivery) is recognised and changes nothing.
	expect(await (await webhook(body, sign(body))).json()).toMatchObject({ duplicate: true });
});

test('the reconcile poll brings back what a missed webhook would have said', async () => {
	const fake = zernio.fakePublisher();
	provide('publisher', fake);
	const ok = await approvedPost('Day 5: published, webhook lost.');
	const bad = await approvedPost('Day 5: failed, webhook lost.');
	await run('stories.publish', { post: ok });
	await run('stories.publish', { post: bad });
	Object.assign(fake.posts.get((await row(ok)).external_id), {
		status: 'published',
		url: 'https://x.com/maiacity/status/2'
	});
	Object.assign(fake.posts.get((await row(bad)).external_id), {
		status: 'failed',
		error: 'duplicate content'
	});
	const out = await run('stories.reconcile', {});
	expect(out.checked).toBeGreaterThanOrEqual(2);
	expect(await row(ok)).toMatchObject({ state: 'posted', url: 'https://x.com/maiacity/status/2' });
	expect(await row(bad)).toMatchObject({ state: 'failed', error: 'duplicate content' });
});

test("a second platform is a connection, not a schema change; the signature check is Zernio's", () => {
	expect(zernio.ZERNIO_PLATFORM.x).toBe('twitter');
	expect(Object.keys(zernio.ZERNIO_PLATFORM).length).toBeGreaterThan(2);
	const body = '{"a":1}';
	const mac = createHmac('sha256', 's');
	const hex = mac.update(body).digest('hex');
	// Lowercase hex HMAC-SHA256 of the raw body (docs.zernio.com/webhooks, Signatures), nothing else.
	expect(zernio.verifySignature('s', body, hex)).toBe(true);
	expect(
		zernio.verifySignature('s', body, createHmac('sha256', 's').update(body).digest('base64'))
	).toBe(false);
	expect(zernio.verifySignature('', body, hex)).toBe(false);
	expect(zernio.verifySignature('s', `${body} `, hex)).toBe(false);
});

test('the real client speaks API v2: idempotency key, PATCH, unwrapped posts, typed errors', async () => {
	// A stub network on Zernio's own host: the real client's requests, and nothing reaches Zernio.
	const base = 'https://api.zernio.com/v2';
	const seen: { method: string; path: string; key: string | null; body: unknown }[] = [];
	const leg = { platform: 'twitter', status: 'scheduled', platformPostUrl: null, error: null };
	useNetwork(async (url, init) => {
		const href = String(url);
		if (!href.startsWith(base)) return guard(url);
		const path = href.slice(base.length);
		const method = init?.method ?? 'GET';
		seen.push({
			method,
			path,
			key: new Headers(init?.headers).get('idempotency-key'),
			body: init?.body ? JSON.parse(String(init.body)) : null
		});
		const json = (b: unknown, status = 200) => Response.json(b, { status });
		if (path.startsWith('/accounts'))
			return json({
				data: [
					{ id: 'acc-1', platform: 'twitter', status: 'connected' },
					{ id: 'acc-2', platform: 'youtube', status: 'disconnected' }
				],
				pagination: { nextCursor: null, hasMore: false }
			});
		if (path === '/posts' && method === 'POST')
			return json({ id: 'zp-1', status: 'scheduled', platforms: [leg] }, 201);
		if (path === '/posts/zp-1' && method === 'PATCH')
			return json({ id: 'zp-1', status: 'scheduled', platforms: [leg] });
		if (path === '/posts/zp-1' && method === 'DELETE') return json({ id: 'zp-1', deleted: true });
		if (path === '/posts/zp-1')
			return json({
				id: 'zp-1',
				status: 'failed',
				platforms: [{ ...leg, status: 'failed', error: { message: 'duplicate content' } }]
			});
		return json({ error: { code: 'post_not_found', message: 'No post.' } }, 404);
	});
	try {
		const real = zernio.zernioPublisher('test-key', base);
		expect(real.real).toBe(true);
		expect(await real.accounts()).toEqual([
			{ id: 'acc-1', platform: 'twitter', active: true },
			{ id: 'acc-2', platform: 'youtube', active: false }
		]);
		const input = {
			key: 'post-uuid',
			text: 'Hello',
			platform: 'twitter',
			accountId: 'acc-1',
			scheduledFor: '2027-01-15T10:00:00.000Z',
			timezone: 'Europe/Berlin'
		};
		expect(await real.publish(input)).toEqual({
			externalId: 'zp-1',
			status: 'scheduled',
			url: null,
			error: null
		});
		const created = seen.find((r) => r.path === '/posts');
		expect(created?.key).toBe('post-uuid');
		expect(created?.body).toEqual({
			content: 'Hello',
			platforms: [{ platform: 'twitter', accountId: 'acc-1' }],
			externalId: 'post-uuid',
			timezone: 'Europe/Berlin',
			scheduledFor: '2027-01-15T10:00:00.000Z'
		});
		await real.reschedule('zp-1', '2027-02-01T08:30:00.000Z', 'Europe/Berlin');
		expect(seen.at(-1)).toMatchObject({ method: 'PATCH', path: '/posts/zp-1' });
		expect(await real.read('zp-1')).toMatchObject({ status: 'failed', error: 'duplicate content' });
		await real.cancel('zp-1');
		expect(seen.at(-1)).toMatchObject({ method: 'DELETE', path: '/posts/zp-1' });
		await expect(real.read('zp-2')).rejects.toThrow('404 post_not_found');
	} finally {
		useNetwork(guard);
	}
	expect(outgoing).toEqual([]);
});
