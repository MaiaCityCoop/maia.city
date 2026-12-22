// A session or agent token is trusted only when live signed it for this environment, now.
// Every refused case is one a forged, replayed or misdirected token would try.
import { beforeAll, expect, test } from 'bun:test';
import { createLocalJWKSet, exportJWK, exportSPKI, generateKeyPair, SignJWT, type JWK } from 'jose';
import { audienceFor } from '../api/audience';

// api/config reads this on import; nothing here connects to it.
process.env.API_URL ??= 'http://localhost:0';
const { verifyToken } = await import('../api/identity');

const ISSUER = 'https://live.example';
const AUD = audienceFor('live');
type Key = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'] | Uint8Array;
type Opts = { iss?: string; aud?: string; key?: Key; alg?: string; kid?: string };

let keys: ReturnType<typeof createLocalJWKSet>;
let edKey: Key;
let otherEd: Key;
let rsaKey: Key;
let publicPem: Uint8Array;
const now = Math.floor(Date.now() / 1000);

beforeAll(async () => {
	const ed = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
	const rsa = await generateKeyPair('RS256');
	edKey = ed.privateKey;
	rsaKey = rsa.privateKey;
	otherEd = (await generateKeyPair('EdDSA', { crv: 'Ed25519' })).privateKey;
	publicPem = new TextEncoder().encode(await exportSPKI(ed.publicKey));
	// The set holds an RSA key too: a trusted key of the wrong algorithm must still be refused.
	const set: JWK[] = [
		{ ...(await exportJWK(ed.publicKey)), kid: 'ed' },
		{ ...(await exportJWK(rsa.publicKey)), kid: 'rsa' }
	];
	keys = createLocalJWKSet({ keys: set });
});

const sign = (claims: Record<string, unknown>, o: Opts = {}) =>
	new SignJWT({ name: 'Ada', role: 'traveler', ...claims })
		.setProtectedHeader({ alg: o.alg ?? 'EdDSA', kid: o.kid ?? 'ed' })
		.setSubject('user-1')
		.setIssuer(o.iss ?? ISSUER)
		.setAudience(o.aud ?? AUD)
		.sign(o.key ?? edKey);
const check = (token: string) => verifyToken(token, AUD, keys, ISSUER);
const timed = (c: Record<string, number> = {}) => ({ iat: now, exp: now + 900, ...c });
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

test("live's EdDSA token for this audience, in its time, is trusted", async () => {
	const claims = await check(await sign(timed()));
	expect(claims?.sub).toBe('user-1');
	expect(claims?.aud).toBe(AUD);
});

test('every other token is refused', async () => {
	const good = await sign(timed());
	const [h, , sig] = good.split('.');
	const cases: [string, Promise<string> | string][] = [
		['audience of another environment', sign(timed(), { aud: audienceFor('next') })],
		['audience of a developer machine', sign(timed(), { aud: audienceFor('localhost') })],
		['issued by someone else', sign(timed(), { iss: 'https://evil.example' })],
		['signed by another key under the trusted kid', sign(timed(), { key: otherEd })],
		['expired', sign(timed({ iat: now - 1000, exp: now - 100 }))],
		['not yet valid', sign(timed({ nbf: now + 600 }))],
		[
			'alg none',
			`${b64({ alg: 'none', kid: 'ed' })}.${b64({ ...timed(), sub: 'user-1', iss: ISSUER, aud: AUD })}.`
		],
		['HS256 keyed with the public key', sign(timed(), { alg: 'HS256', key: publicPem })],
		[
			'RS256 by a trusted RSA key (algorithm pinned)',
			sign(timed(), { alg: 'RS256', kid: 'rsa', key: rsaKey })
		],
		[
			'signature moved onto other claims',
			`${h}.${b64({ ...timed(), sub: 'admin-1', iss: ISSUER, aud: AUD })}.${sig}`
		],
		['not a token', 'not-a-token']
	];
	for (const [why, token] of cases) {
		const claims = await check(await token);
		expect(claims ? `accepted: ${why}` : null).toBeNull();
	}
});
