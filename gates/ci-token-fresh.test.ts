// G (I-246) Every report CI sends to live carries a token that is still valid, however long the job
// runs. Before, the gate runner fetched one GitHub OIDC token (valid 5 minutes) at its start and
// held it: once main's gate job ran past 5 minutes, live refused every later report (401, expired)
// and main went red with no defect. Now scripts/live-call.ts hands every caller a fresh token,
// re-fetched when the cached one is near its expiry, and the gate runner holds none.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { call, oidcToken, TOKEN_MARGIN_S } from '../scripts/live-call';

const realFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = realFetch;
});

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (exp: number, n: number) => `${b64({ alg: 'none' })}.${b64({ exp, n })}.sig`;

/** A fake GitHub OIDC issuer (tokens live 300 s) and a fake live that checks each token's expiry. */
function fakeGithubAndLive(clock: { now: number }) {
	let minted = 0;
	const accepted: string[] = [];
	const refused: string[] = [];
	globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
		const url = String(input);
		if (url.startsWith('https://token.example/')) {
			minted++;
			return Response.json({ value: jwt(Math.floor(clock.now / 1000) + 300, minted) });
		}
		const auth = new Headers(init?.headers).get('authorization') ?? '';
		const payload = JSON.parse(Buffer.from(auth.split('.')[1] ?? '', 'base64url').toString());
		const op = url.split('/ci/')[1] ?? '';
		if (payload.exp * 1000 <= clock.now) {
			refused.push(op);
			return Response.json({ error: 'untrusted' }, { status: 401 });
		}
		accepted.push(op);
		return Response.json({ ok: true });
	}) as typeof fetch;
	return { accepted, refused, minted: () => minted };
}

test('a job longer than a token lifetime reports every verdict', async () => {
	process.env.ACTIONS_ID_TOKEN_REQUEST_URL = 'https://token.example/?x=1';
	process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN = 'bearer';
	const clock = { now: Date.UTC(2026, 11, 9, 22, 54, 0) };
	const realNow = Date.now;
	Date.now = () => clock.now;
	try {
		const live = fakeGithubAndLive(clock);
		// 280 reports, one every 2 s: a 9-minute job, well past a 5-minute token.
		for (let i = 0; i < 280; i++) {
			await call(await oidcToken(), 'snapshot.report', { i });
			clock.now += 2_000;
		}
		expect(live.refused).toEqual([]);
		expect(live.accepted.length).toBe(280);
		// Cached between reports: a handful of tokens, not one per call.
		expect(live.minted()).toBeGreaterThanOrEqual(2);
		expect(live.minted()).toBeLessThan(10);
		expect(TOKEN_MARGIN_S).toBeGreaterThanOrEqual(60);
	} finally {
		Date.now = realNow;
	}
});

test('the gate runner holds no token for the whole job', () => {
	const src = readFileSync('delivery/runner.ts', 'utf8');
	expect(src).not.toMatch(/const token\s*=/);
	expect(src).not.toMatch(/call(<[^>]*>)?\(\s*token\b/);
});
