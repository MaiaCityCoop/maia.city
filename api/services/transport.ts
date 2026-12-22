// The one way out to a third party. egress(service, url, init) refuses a host the service
// does not declare (api/services/registry.ts), aborts each attempt after the service's timeout,
// retries only what is safe to repeat (GET, HEAD, or a request with an Idempotency-Key) on a
// network error, a 429 or a 5xx, with backoff and jitter (never sooner than a Retry-After the
// provider sent), and records each call's duration and outcome. It never logs a request's
// headers or body. RedPill's attested connection (api/ai.ts, api/asr.ts) is its own transport: it
// verifies the TEE and pins TLS end to end. A gate holds this. A 'public' service dials
// through dialPublic: every address the name resolves to is checked (api/services/address.ts) in
// the connection's own lookup, so the checked address is the one connected to, and each redirect is
// a new checked dial.
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { LookupFunction } from 'node:net';
import type { IncomingMessage } from 'node:http';
import { retry } from '../retry';
import { assertPublicUrl, isPublic, NotPublic } from './address';
import { SERVICES, type ServiceName } from './registry';

export { SERVICES, type ServiceName } from './registry';

/** Carries one allowed request: the real network, or the one a test injected. */
export type Network = (url: URL, init: RequestInit) => Promise<Response>;

/** The runtime's own fetch, taken once: a test that swaps the global later changes nothing here. */
const nativeFetch: typeof fetch = fetch.bind(globalThis);

/** The network a test injected; it answers every host the allow-lists let through. */
let injected: Network | null = null;

/** Tests only: answer every egress call with this network (null restores the real one). */
export function useNetwork(network: Network | null) {
	injected = network;
}

/** Whether the service may reach this URL. No host passes by its name alone. */
export function allowed(service: ServiceName, url: URL): boolean {
	const { hosts } = SERVICES[service];
	if (hosts === 'public') return url.protocol === 'https:' || url.protocol === 'http:';
	return (
		url.protocol === 'https:' &&
		hosts.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
	);
}

const safeToRepeat = (init: RequestInit) =>
	['GET', 'HEAD'].includes((init.method ?? 'GET').toUpperCase()) ||
	new Headers(init.headers).has('idempotency-key');

/** A response worth another try: the service is busy or failing, not refusing the request. */
const retryable = (status: number) => status === 429 || status >= 500;

type Stat = { calls: number; failures: number; totalMs: number };
const stats = new Map<ServiceName, Stat>();

/** Calls, failures and time spent per service since this process started. */
export const egressStats = (): Record<string, Stat> =>
	Object.fromEntries([...stats].map(([k, v]) => [k, { ...v }]));

/** The caller's abort: thrown through retry() untouched, so it is not tried again. */
class Stop extends Error {
	constructor(public reason: unknown) {
		super('stopped');
	}
}

class Retryable extends Error {
	constructor(public response: Response) {
		super(`retryable ${response.status}`);
	}
}

/** Longest Retry-After we sit out: past it the caller is better off failing and coming back. */
const RETRY_AFTER_MAX_MS = 30_000;

/** A Retry-After header (seconds or an HTTP date) in milliseconds, capped; 0 when absent. */
export function retryAfterMs(res: Response, now = Date.now()): number {
	const h = res.headers.get('retry-after')?.trim();
	if (!h) return 0;
	const ms = /^\d+$/.test(h) ? Number(h) * 1000 : Date.parse(h) - now;
	return Number.isFinite(ms) ? Math.min(Math.max(ms, 0), RETRY_AFTER_MAX_MS) : 0;
}

/** Resolves every address of a name and refuses unless all are public; the connection dials it. */
const checkedLookup: LookupFunction = (host, options, done) => {
	dnsLookup(host, { all: true, family: options.family ?? 0 }, (err, list: LookupAddress[]) => {
		if (err) return done(err, '', 4);
		if (!list.length || list.some((a) => !isPublic(a.address))) return done(new NotPublic(), '', 4);
		if (options.all) return (done as (e: null, l: LookupAddress[]) => void)(null, list);
		done(null, list[0].address, list[0].family);
	});
};

const MAX_REDIRECTS = 5;

/** The answer's body as a web stream, read only as fast as the caller reads it. */
function bodyOf(res: IncomingMessage): ReadableStream<Uint8Array> {
	const chunks = res[Symbol.asyncIterator]();
	return new ReadableStream<Uint8Array>({
		async pull(c) {
			const { done, value } = await chunks.next();
			if (done) c.close();
			else c.enqueue(new Uint8Array(value));
		},
		cancel: () => void res.destroy()
	});
}

/** One request to one public URL, its address checked as it is dialled; redirects not followed. */
function dialOnce(url: URL, init: RequestInit, signal: AbortSignal): Promise<Response> {
	assertPublicUrl(url);
	const { body } = init;
	if (body != null && typeof body !== 'string' && !(body instanceof Uint8Array))
		throw new Error('egress: a public service sends a string or bytes');
	const method = (init.method ?? 'GET').toUpperCase();
	const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
	return new Promise((resolve, reject) => {
		const headers = Object.fromEntries(new Headers(init.headers));
		const req = request(url, { method, headers, lookup: checkedLookup, signal }, (res) => {
			const out = new Headers();
			for (const [k, v] of Object.entries(res.headers))
				for (const x of [v ?? []].flat()) out.append(k, x);
			const status = res.statusCode ?? 502;
			const empty = method === 'HEAD' || status === 204 || status === 304;
			if (empty) res.resume();
			const stream = empty ? null : bodyOf(res);
			resolve(new Response(stream, { status, statusText: res.statusMessage, headers: out }));
		});
		req.on('error', (e) => reject(e instanceof NotPublic ? new Stop(e) : e));
		req.end(body ?? undefined);
	});
}

/** A request to a public URL: redirects followed by hand (unless 'manual'), each hop checked. */
async function dialPublic(url: URL, init: RequestInit, signal: AbortSignal): Promise<Response> {
	const fetchHop = (u: URL, i: RequestInit) => {
		// An injected network answers each hop; the hop's URL is still checked before it is asked.
		if (injected) {
			assertPublicUrl(u);
			return injected(u, { ...i, redirect: 'manual', signal });
		}
		return dialOnce(u, i, signal).catch((e) => {
			throw e instanceof Stop ? e : e instanceof NotPublic ? new Stop(e) : e;
		});
	};
	let hop = url;
	let hopInit = init;
	for (let n = 0; ; n++) {
		const res = await fetchHop(hop, hopInit);
		const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
		if (!location || init.redirect === 'manual') return withUrl(res, hop);
		await res.body?.cancel();
		if (init.redirect === 'error' || n >= MAX_REDIRECTS)
			throw new Stop(new NotPublic('too_many_redirects'));
		hop = new URL(location, hop);
		if (hop.protocol !== 'http:' && hop.protocol !== 'https:')
			throw new Stop(new NotPublic('not_http'));
		// 307 and 308 repeat the request; the others turn it into a GET without a body.
		if (res.status !== 307 && res.status !== 308)
			hopInit = { ...hopInit, method: 'GET', body: undefined };
	}
}

/** The response, saying which URL answered it (Response.url is read-only). */
const withUrl = (res: Response, url: URL) =>
	Object.defineProperty(res, 'url', { value: url.href, configurable: true });

/** The third party's answer; throws when the host is not the service's or every attempt failed. */
export async function egress(
	service: ServiceName,
	url: string | URL,
	init: RequestInit = {}
): Promise<Response> {
	const target = new URL(url);
	if (!allowed(service, target))
		throw new Error(`egress: ${service} may not call ${target.protocol}//${target.hostname}`);
	const { timeoutMs, attempts, hosts } = SERVICES[service];
	const tries = safeToRepeat(init) ? attempts : 1;
	const started = performance.now();
	const stat = stats.get(service) ?? { calls: 0, failures: 0, totalMs: 0 };
	stats.set(service, stat);
	stat.calls++;
	// The provider's own Retry-After, when it sent one: no retry comes sooner than it asked.
	let wait = 0;
	try {
		return await retry(
			async (attempt) => {
				wait = 0;
				// The caller gave up: no attempt is started for it, and none is retried.
				if (init.signal?.aborted) throw new Stop(init.signal.reason);
				const timeout = AbortSignal.timeout(timeoutMs);
				const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
				const res =
					hosts === 'public'
						? await dialPublic(target, init, signal).catch((e) => {
								throw e instanceof NotPublic ? new Stop(e) : e;
							})
						: await (injected ?? nativeFetch)(target, { ...init, signal });
				if (retryable(res.status) && attempt < tries) {
					wait = retryAfterMs(res);
					await res.body?.cancel();
					throw new Retryable(res);
				}
				if (!res.ok) stat.failures++;
				return res;
			},
			{ attempts: tries, baseMs: 250, maxMs: 4_000, minMs: () => wait }
		);
	} catch (e) {
		stat.failures++;
		throw e instanceof Stop ? e.reason : e;
	} finally {
		stat.totalMs += performance.now() - started;
	}
}
