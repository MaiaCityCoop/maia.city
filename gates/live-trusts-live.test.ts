// G (I-304) Live trusts only live. Found 2026-12-10: every environment shared the token audience
// 'maia-city', so a live admin's token on next (which runs main's unsigned code) could be replayed
// on live, and live's release.sign accepted a passkey assertion made on next.maia.city. Now each
// environment has its own audience; a session on the account system is bound at sign-in to the
// page the passkey signed (never a header); a token carries only its session's audience; a session
// from another environment may not act on the account; the hand-off gives localhost a local
// session; a relayed browser session without an Origin is refused; and only live's own page may
// collect a release signature.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
	audienceFor,
	clientDataOrigin,
	FOREIGN_SESSION_PATHS,
	passkeyOriginsFor,
	sessionAudience,
	signOriginsFor
} from '../api/audience';
import { LIVE_ORIGIN, STAGING_ORIGIN } from '../api/urls';

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const live = { origin: LIVE_ORIGIN, audience: audienceFor('live') };

test('every environment has its own audience, and none is the old shared one', () => {
	const all = ['live', 'next', 'localhost'].map(audienceFor);
	expect(new Set(all).size).toBe(3);
	expect(all).not.toContain('maia-city');
	// main and PR previews share next's page origin, so they share its (staging) audience.
	expect(audienceFor('main')).toBe(audienceFor('next'));
	expect(audienceFor('preview/pr-7')).toBe(audienceFor('next'));
});

test("a session is bound to the page that made it; only live's page binds live", () => {
	expect(sessionAudience(LIVE_ORIGIN, live)).toBe(audienceFor('live'));
	expect(sessionAudience(STAGING_ORIGIN, live)).toBe(audienceFor('next'));
	expect(sessionAudience('http://localhost:5173', live)).toBe(audienceFor('localhost'));
	expect(sessionAudience('https://evil.example', live)).toBeNull();
	expect(sessionAudience(null, live)).toBeNull();
	// A local account system (tests) binds its own page to its own audience.
	const local = { origin: 'http://localhost:5174', audience: audienceFor('localhost') };
	expect(sessionAudience('http://localhost:5174', local)).toBe(audienceFor('localhost'));
});

test('the binding reads the origin the authenticator signed, not a header', () => {
	const clientDataJSON = Buffer.from(
		JSON.stringify({ type: 'webauthn.get', challenge: 'c', origin: STAGING_ORIGIN })
	).toString('base64url');
	expect(clientDataOrigin({ response: { response: { clientDataJSON } } })).toBe(STAGING_ORIGIN);
	expect(clientDataOrigin({})).toBeNull();
	expect(clientDataOrigin({ response: { response: { clientDataJSON: '%%' } } })).toBeNull();

	const auth = src('api/auth.ts');
	expect(auth).toMatch(
		/create:\s*\{\s*before:\s*async \(session, ctx\) => bindSession\(session, ctx\?\.body\)/
	);
	expect(auth).toMatch(/sessionAudience\(clientDataOrigin\(body\)/);
});

test('a token carries only its session audience, and live accepts only its own', () => {
	const auth = src('api/auth.ts');
	expect(auth).toMatch(/aud: tokenAudience\(session\)/);
	expect(auth).toMatch(/disableSettingJwtHeader: true/);
	expect(auth).not.toMatch(/JWT_AUDIENCE/);
	const identity = src('api/identity.ts');
	expect(identity).toMatch(/resolve\(authorization, config\.audience\)/);
	expect(src('api/config.ts')).toMatch(/audience: audienceFor\(env\)/);
	expect(src('api/config.ts')).not.toMatch(/'maia-city'/);
});

test('a session from another environment may not act on the account', () => {
	for (const path of ['/oauth2/consent', '/oauth2/authorize', '/delete-user', '/change-email'])
		expect(FOREIGN_SESSION_PATHS.has(path)).toBe(false);
	for (const path of ['/get-session', '/token', '/sign-out'])
		expect(FOREIGN_SESSION_PATHS.has(path)).toBe(true);
	expect(src('api/auth.ts')).toMatch(/audience !== config\.audience/);
});

test("release.sign on live lists no origin but live's own page", () => {
	expect(signOriginsFor()).toEqual([LIVE_ORIGIN]);
	expect(passkeyOriginsFor()).toContain(STAGING_ORIGIN); // sign-in still works on next
	for (const file of ['api/ops/release.ts', 'api/ops/policy.ts'])
		expect(src(file)).toMatch(/await verifyReview\(/);
	expect(src('api/ops/passkey.ts')).toMatch(/expectedOrigin: config\.signOrigins/);
});

test('the hand-off gives localhost a local session, single use and short-lived', () => {
	const handoff = src('api/handoff.ts');
	expect(handoff).toMatch(
		/createSession\(user\.id, false, \{\s*audience: audienceFor\('localhost'\)/
	);
	expect(handoff).toMatch(/consumeVerificationValue/);
	expect(handoff).toMatch(/Date\.now\(\) \+ 60_000/);
});

test('a relayed browser session without an Origin is refused', async () => {
	const index = src('api/index.ts');
	const guard = index.indexOf("if (!c.req.header('origin') && c.req.header('x-auth-cookies'))");
	expect(guard).toBeGreaterThan(0);
	// It runs before the account system's routes are mounted, so it covers /api/auth/* too.
	expect(guard).toBeLessThan(index.indexOf("app.on(['GET', 'POST'], '/api/auth/*'"));
});
