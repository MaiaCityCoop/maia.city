import {
	PUBLIC_API_URL,
	PUBLIC_AUTH_URL,
	PUBLIC_ENV_NAME,
	PUBLIC_LIVE_APP_URL,
	PUBLIC_SIGNIN
} from '$app/env/public';
import { createAuthClient } from 'better-auth/client';
import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { expiryOf } from './arrive.ts';
import { sseParser } from './sse.ts';

const trim = (u: string) => u.replace(/\/$/, '');
export const API_URL = trim(PUBLIC_API_URL);
export const AUTH_URL = trim(PUBLIC_AUTH_URL);
export const ENV_NAME = PUBLIC_ENV_NAME;
export const SIGNIN = PUBLIC_SIGNIN === 'handoff' ? 'handoff' : 'passkey';

/**
 * One account system (live) for every environment. Its session cookies travel
 * in headers (see api/cookie-relay.ts). The jar is keyed by the account
 * system's URL, and every environment on GitHub Pages shares one origin, so
 * signing in once signs you in everywhere.
 */
const JAR_KEY = `maia-auth:${AUTH_URL}`;
type Jar = Record<string, string>;

function readJar(): Jar {
	try {
		return JSON.parse(localStorage.getItem(JAR_KEY) ?? '{}');
	} catch {
		return {};
	}
}

function absorb(res: Response) {
	const raw = res.headers.get('x-auth-set-cookies');
	if (!raw) return;
	const jar = readJar();
	for (const c of JSON.parse(raw) as { name: string; value: string; delete: boolean }[]) {
		if (c.delete) delete jar[c.name];
		else jar[c.name] = c.value;
	}
	localStorage.setItem(JAR_KEY, JSON.stringify(jar));
}

/** fetch() against the account system, carrying the relayed session cookies. */
async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
	const headers = new Headers(init.headers);
	const cookies = Object.entries(readJar())
		.map(([k, v]) => `${k}=${v}`)
		.join('; ');
	if (cookies) headers.set('x-auth-cookies', cookies);
	const res = await fetch(`${AUTH_URL}${path}`, { ...init, headers, credentials: 'omit' });
	absorb(res);
	return res;
}

export const authClient = createAuthClient({
	baseURL: `${AUTH_URL}/api/auth`,
	// oauthProviderClient: on /login/ and /consent/ it attaches the signed OAuth request to calls.
	// emailOTPClient: level 2 adds a verified email to the passkey account by a code.
	plugins: [passkeyClient(), oauthProviderClient(), emailOTPClient()],
	fetchOptions: {
		credentials: 'omit',
		customFetchImpl: (input, init) => {
			const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
			return authFetch(url.slice(AUTH_URL.length), init);
		}
	}
});

/** Short-lived JWT from the account system, proving who you are to any environment. */
let cached: { token: string; exp: number } | null = null;
/** Ops that start together share one token request (the account system rate-limits it). */
let pending: Promise<string | null> | null = null;
async function fetchToken(): Promise<string | null> {
	const res = await authFetch('/api/auth/token');
	// A session made before tokens were bound to one environment, or for another one, mints
	// nothing: drop it so the next sign-in makes one for this page.
	if (res.status === 401 || res.status === 403) localStorage.removeItem(JAR_KEY);
	if (!res.ok) return null;
	const { token } = (await res.json()) as { token: string };
	cached = { token, exp: expiryOf(token) };
	return token;
}
function token(): Promise<string | null> {
	if (cached && cached.exp - 60 > Date.now() / 1000) return Promise.resolve(cached.token);
	pending ??= fetchToken().finally(() => (pending = null));
	return pending;
}

/** The next token is fetched anew, so it carries what just changed (a verified email). */
export function refreshToken() {
	cached = null;
	pending = null;
}

function acceptSignIn(result: { error: { message?: string } | null }) {
	if (result.error)
		throw new Error(result.error.message ?? 'Your passkey did not confirm. Try again.');
	refreshToken();
}

/** A new account: this device keeps its key, saved under the person's own name. */
export async function signUpWithPasskey(name: string) {
	acceptSignIn(
		await authClient.passkey.addPasskey({ name: name.trim(), context: name, createSession: true })
	);
}

/** Sends a code to the address somebody wants to add to their account. */
export const sendEmailCode = (email: string) =>
	authClient.emailOtp.requestEmailChange({ newEmail: email.trim() });

/** With the code from the mail the address is theirs; the next token says so. */
export async function confirmEmail(email: string, code: string) {
	const res = await authClient.emailOtp.changeEmail({ newEmail: email.trim(), otp: code.trim() });
	refreshToken();
	return res;
}

export async function signInWithPasskey() {
	acceptSignIn(await authClient.signIn.passkey());
}

/**
 * The one step-up for Better Auth's sensitive endpoints (the session list, deleting the
 * account), which want a session younger than freshAge. A passkey sign-in makes a new, fresh
 * session for the same person; the caller then retries only what was refused. Freshness itself
 * stays required on the account system.
 */
export async function confirmWithPasskey(userId: string): Promise<void> {
	acceptSignIn(await authClient.signIn.passkey());
	const now = await authClient.getSession();
	if (now.data?.user.id !== userId)
		throw new Error('That passkey belongs to another account. Use the one for this account.');
}

export function clearSession() {
	cached = null;
	pending = null;
	localStorage.removeItem(JAR_KEY);
}

/** fetch() against this environment's API, with the live account's JWT. */
export async function api(path: string, init: RequestInit = {}): Promise<Response> {
	const headers = new Headers(init.headers);
	const t = await token();
	if (t) headers.set('authorization', `Bearer ${t}`);
	return fetch(`${API_URL}${path}`, { ...init, headers, credentials: 'omit' });
}

export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
	const headers = new Headers(init.headers);
	if (typeof init.body === 'string') headers.set('content-type', 'application/json');
	const res = await api(path, { ...init, headers });
	if (!res.ok) {
		const body = (await res.json().catch(() => ({}))) as { error?: string };
		throw new ApiError(
			`${init.method ?? 'GET'} ${path} → ${res.status}`,
			res.status,
			body.error ?? ''
		);
	}
	return res.json() as Promise<T>;
}

/**
 * Runs one op through the streaming route: onEvent sees each event as it arrives; resolves
 * with the op's result. Throws ApiError 'stream_unavailable' only when the stream never opened
 * (nothing ran, so the caller may fall back to the plain op); any later failure carries its code.
 */
export async function opStream<T>(
	name: string,
	input: object,
	onEvent: (event: string, data: Record<string, unknown>) => void
): Promise<T> {
	const path = `/api/stream/${name}`;
	const res = await api(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
		body: JSON.stringify(input)
		// no connection: answered below as a stream that did not open
	}).catch(() => null);
	const open = res?.ok && res.body && res.headers.get('content-type')?.includes('event-stream');
	if (!res || !open)
		throw new ApiError(`POST ${path} → no stream`, res?.status ?? 0, 'stream_unavailable');
	let end: { result?: T; code?: string } | null = null;
	const push = sseParser((event, data) => {
		const d = (data ?? {}) as Record<string, unknown>;
		if (event === 'done') end = { result: d.result as T };
		else if (event === 'error') end = { code: String(d.code ?? 'internal') };
		else onEvent(event, d);
	});
	const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
	for (let r = await reader.read(); !r.done; r = await reader.read()) push(r.value);
	const last = end as { result?: T; code?: string } | null;
	if (!last) throw new ApiError(`POST ${path} → stream ended early`, res.status, 'stream_broken');
	if (last.code !== undefined) throw new ApiError(`POST ${path} → ${last.code}`, 400, last.code);
	return last.result as T;
}

/** A failed API call: the message stays `METHOD path → status`; `code` is the op's error code. */
export class ApiError extends Error {
	constructor(
		message: string,
		public status: number,
		public code: string
	) {
		super(message);
	}
}

// --- Local dev hand-off: localhost borrows a live session -------------------

/** On localhost: go sign in on the live site, which sends you back here. */
export function startHandoff() {
	const target = new URL(PUBLIC_LIVE_APP_URL);
	target.searchParams.set('handoff', location.origin);
	location.href = target.href;
}

/** On the live site: create a one-time code for a localhost origin and go there. */
export async function completeHandoff(returnTo: string) {
	const res = await authFetch('/api/auth/handoff/create', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ returnTo })
	});
	if (!res.ok) throw new Error(`Hand-off refused (${res.status})`);
	location.href = ((await res.json()) as { url: string }).url;
}

/** On localhost: redeem the code from the URL fragment for a live session. */
export async function redeemHandoff(): Promise<boolean> {
	const code = new URLSearchParams(location.hash.slice(1)).get('handoff');
	if (!code) return false;
	history.replaceState(null, '', location.pathname + location.search);
	const res = await authFetch('/api/auth/handoff/redeem', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ code })
	});
	return res.ok;
}

export type Role = 'admin' | 'traveler';
export type Me = { id: string; name: string; role: Role; liveRole: Role; env: string };
