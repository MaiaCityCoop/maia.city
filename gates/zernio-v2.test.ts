// Zernio fully on API v2. Every list Zernio pages is read by cursor until hasMore is
// false; an error is v2's one error body as a typed ZernioError (code, type, param, retryable,
// requestId), retried only when Zernio says retryable and the call is safe to repeat; a 429 waits
// Retry-After when Zernio sends it; a 202 answers with a job that is read at /jobs/{jobId} until it
// succeeded or failed. No source calls zernio.com/api/v1 except the webhook registration, which
// says why next to the call. Nothing here reaches Zernio: a stub on a host that cannot exist.
import { beforeAll, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// api/config.ts needs the deployment's address at import; these name no real host.
process.env.NEON_BRANCH_ID ??= 'br-gate';
process.env.NEON_FUNCTION_HOST_SUFFIX ??= '.zernio-gate.invalid';

let zernio: any;
beforeAll(async () => {
	zernio = await import('../api/zernio');
});

const base = 'https://api.zernio.com/v2';
type Seen = { method: string; path: string; key: string | null; at: number };
type Reply = (path: string, method: string, n: number) => Response;

/** Points egress at a stub network for the length of fn; every request is recorded. */
async function stub<T>(reply: Reply, fn: (seen: Seen[]) => Promise<T>): Promise<T> {
	const seen: Seen[] = [];
	useNetwork(async (url, init) => {
		const href = String(url);
		if (!href.startsWith(base)) throw new Error(`unexpected request to ${href}`);
		const path = href.slice(base.length);
		const method = init?.method ?? 'GET';
		seen.push({
			method,
			path,
			key: new Headers(init?.headers).get('idempotency-key'),
			at: Date.now()
		});
		return reply(path, method, seen.length);
	});
	try {
		return await fn(seen);
	} finally {
		useNetwork(null);
	}
}
const json = (b: unknown, status = 200, headers: Record<string, string> = {}) =>
	Response.json(b, { status, headers });
const noSleep = { sleep: async () => {} };
const input = {
	key: 'post-uuid',
	text: 'Hello',
	platform: 'twitter',
	accountId: 'acc-1',
	scheduledFor: null,
	timezone: 'Europe/Berlin'
};

test('accounts follow the cursor until hasMore is false', async () => {
	const pages: Record<string, unknown> = {
		'/accounts?limit=100': {
			data: [{ id: 'a1', platform: 'twitter', status: 'connected' }],
			pagination: { nextCursor: 'c2', hasMore: true }
		},
		'/accounts?limit=100&cursor=c2': {
			data: [{ id: 'a2', platform: 'youtube', status: 'connected' }],
			pagination: { nextCursor: null, hasMore: false }
		}
	};
	await stub(
		(path) => json(pages[path] ?? { error: { code: 'not_found' } }, pages[path] ? 200 : 404),
		async (seen) => {
			const real = zernio.zernioPublisher('k', base, noSleep);
			expect((await real.accounts()).map((a: { id: string }) => a.id)).toEqual(['a1', 'a2']);
			expect(seen.map((s) => s.path)).toEqual(Object.keys(pages));
		}
	);
});

test('an error is a typed ZernioError with v2 fields, and a refusal is not retried', async () => {
	const body = {
		error: {
			code: 'unknown_field',
			type: 'invalid_request',
			message: 'Unknown field "foo".',
			param: 'foo',
			retryable: false,
			requestId: 'req_1'
		}
	};
	await stub(
		() => json(body, 400),
		async (seen) => {
			const real = zernio.zernioPublisher('k', base, noSleep);
			const e = await real.read('zp-1').catch((x: unknown) => x);
			expect(e).toBeInstanceOf(zernio.ZernioError);
			expect(e).toMatchObject({
				status: 400,
				code: 'unknown_field',
				type: 'invalid_request',
				param: 'foo',
				retryable: false,
				requestId: 'req_1'
			});
			expect(String(e.message)).toContain('400 unknown_field');
			expect(seen).toHaveLength(1);
		}
	);
});

test('a retryable error is retried when safe to repeat, never a write without its key', async () => {
	const busy = json({ error: { code: 'idempotency_in_progress', retryable: true } }, 409);
	const post = { id: 'zp-1', status: 'scheduled', platforms: [{ status: 'scheduled' }] };
	await stub(
		(_p, _m, n) => (n === 1 ? busy.clone() : json(post, 201)),
		async (seen) => {
			const real = zernio.zernioPublisher('k', base, noSleep);
			expect((await real.publish(input)).externalId).toBe('zp-1');
			expect(seen).toHaveLength(2);
			expect(seen.every((s) => s.key === 'post-uuid')).toBe(true);
		}
	);
	// PATCH carries no Idempotency-Key: one try, then the typed error.
	await stub(
		() => busy.clone(),
		async (seen) => {
			const real = zernio.zernioPublisher('k', base, noSleep);
			await expect(real.reschedule('zp-1', '2027-01-01T00:00:00Z', 'UTC')).rejects.toMatchObject({
				code: 'idempotency_in_progress',
				retryable: true
			});
			expect(seen).toHaveLength(1);
		}
	);
});

test('a 429 waits the Retry-After Zernio sends', async () => {
	const post = { id: 'zp-1', status: 'published', platforms: [{ status: 'published' }] };
	await stub(
		(_p, _m, n) =>
			n === 1
				? json({ error: { code: 'rate_limited', retryable: true } }, 429, { 'retry-after': '1' })
				: json(post),
		async (seen) => {
			const real = zernio.zernioPublisher('k', base, noSleep);
			expect((await real.read('zp-1')).status).toBe('published');
			expect(seen).toHaveLength(2);
			expect(seen[1].at - seen[0].at).toBeGreaterThanOrEqual(950);
		}
	);
});

test('a 202 job is read at /jobs/{jobId} until it succeeded, and a failed job throws', async () => {
	const post = { id: 'zp-9', status: 'scheduled', platforms: [{ status: 'scheduled' }] };
	const jobs = ['queued', 'running', 'succeeded'];
	await stub(
		(path, method, n) => {
			if (path === '/posts' && method === 'POST')
				return json({ jobId: 'job-1', status: 'queued' }, 202);
			if (path === '/jobs/job-1')
				return json({ id: 'job-1', status: jobs[n - 2], result: n === 4 ? post : null });
			return json({ error: { code: 'not_found' } }, 404);
		},
		async (seen) => {
			const real = zernio.zernioPublisher('k', base, noSleep);
			expect((await real.publish(input)).externalId).toBe('zp-9');
			expect(seen.map((s) => s.path)).toEqual([
				'/posts',
				'/jobs/job-1',
				'/jobs/job-1',
				'/jobs/job-1'
			]);
		}
	);
	await stub(
		(path) =>
			path === '/posts'
				? json({ jobId: 'job-2', status: 'queued' }, 202)
				: json({
						id: 'job-2',
						status: 'failed',
						error: { code: 'platform_rejected', message: 'No.', retryable: false }
					}),
		async () => {
			const real = zernio.zernioPublisher('k', base, noSleep);
			await expect(real.publish(input)).rejects.toMatchObject({ code: 'platform_rejected' });
		}
	);
});

/** Every source file under these folders. */
function sources(dirs: string[]): string[] {
	const out: string[] = [];
	const walk = (d: string) => {
		for (const f of readdirSync(d)) {
			const p = join(d, f);
			if (statSync(p).isDirectory()) walk(p);
			else if (/\.(ts|svelte|ya?ml)$/.test(f)) out.push(p);
		}
	};
	for (const d of dirs) walk(d);
	return out;
}

test('no call to zernio.com/api/v1 is left but the webhook registration, with its reason', () => {
	const v1 = sources(['api', 'src', 'scripts', '.github/workflows']).filter((f) =>
		/zernio\.com\/api\/v1/.test(readFileSync(f, 'utf8'))
	);
	expect(v1).toEqual(['scripts/zernio-webhook.ts']);
	const script = readFileSync('scripts/zernio-webhook.ts', 'utf8');
	// The reason sits on the line above the one v1 base.
	expect(script).toMatch(/\/\/ v1 on purpose:.*\n.*zernio\.com\/api\/v1/);
});
