import { claims as fixture } from '../test/helpers/fixtures';
// G-1 The judge accepts only trusted reports. A gate source: stored on live by hash.
import { beforeAll, expect, test } from 'bun:test';
import {
	createLocalJWKSet,
	exportJWK,
	exportSPKI,
	generateKeyPair,
	SignJWT,
	type JWK,
	type JWTVerifyGetKey
} from 'jose';
import { CI_AUDIENCE, CI_ISSUER, CI_BILLING_WORKFLOW, verifyCiToken } from '../api/ci';

type Key = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'] | Uint8Array;
type Opts = { iss?: string; aud?: string; key?: Key; alg?: string; exp?: number; nbf?: number };
let sign: (claims: Record<string, unknown>, opts?: Opts) => Promise<string>;
/** I-383: keys an attacker can hold: another RSA pair, and the trusted public key's own bytes. */
let otherKey: Key;
let publicPem: Uint8Array;
let keys: JWTVerifyGetKey;

beforeAll(async () => {
	const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
	const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
	keys = createLocalJWKSet({ keys: [jwk] });
	otherKey = (await generateKeyPair('RS256')).privateKey;
	publicPem = new TextEncoder().encode(await exportSPKI(publicKey));
	const now = Math.floor(Date.now() / 1000);
	sign = (claims, opts = {}) => {
		const jwt = new SignJWT(claims)
			.setProtectedHeader({ alg: opts.alg ?? 'RS256', kid: 'k1' })
			.setIssuer(opts.iss ?? CI_ISSUER)
			.setAudience(opts.aud ?? CI_AUDIENCE)
			.setIssuedAt(opts.exp !== undefined ? opts.exp - 300 : now)
			.setExpirationTime(opts.exp ?? now + 300);
		if (opts.nbf !== undefined) jwt.setNotBefore(opts.nbf);
		return jwt.sign(opts.key ?? privateKey);
	};
});

const sha = 'a'.repeat(40);
const good = {
	repository: 'MaiaCityCoop/maia.city',
	job_workflow_ref: CI_BILLING_WORKFLOW,
	event_name: 'workflow_dispatch',
	ref: 'refs/heads/main',
	sha,
	run_id: '1'
};
const verify = async (claims: Record<string, unknown>, opts?: Opts) =>
	verifyCiToken(`Bearer ${await sign(claims, opts)}`, keys);

test('the only generic CI identity is pinned billing on main, never PR code or a branch push', async () => {
	expect(await verify(good)).toEqual(fixture.main(sha, { runId: '1' }));
	expect((await verify({ ...good, event_name: 'workflow_run' })).runner).toBe('billing');
	for (const event_name of ['pull_request', 'merge_group', 'push', 'schedule']) {
		await expect(verify({ ...good, event_name })).rejects.toThrow(/untrusted/);
	}
});

test('everything else is refused', async () => {
	const refused: (() => Promise<unknown>)[] = [
		() => verifyCiToken(undefined, keys),
		() => verifyCiToken('Bearer not-a-token', keys),
		() => verify(good, { iss: 'https://evil.example' }),
		() => verify(good, { aud: 'someone-else' }),
		() => verify({ ...good, repository: 'someone/fork' }),
		() =>
			verify({
				...good,
				job_workflow_ref:
					'MaiaCityCoop/maia.city/.github/workflows/gate-runner.yml@refs/pull/61/merge'
			}),
		() =>
			verify({
				...good,
				job_workflow_ref: 'MaiaCityCoop/maia.city/.github/workflows/other.yml@refs/heads/main'
			}),
		() => verify({ ...good, event_name: 'pull_request', ref: 'refs/pull/61/merge' }),
		() => verify({ ...good, event_name: 'push', ref: 'refs/heads/feature' }),
		() => verify({ ...good, ref: 'refs/heads/live' }),
		() => verify({ ...good, sha: 'short' })
	];
	for (const r of refused) await expect(r()).rejects.toThrow(/untrusted/);
});

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

test('I-383: a token is trusted only for its signature by a trusted key, its algorithm and its time', async () => {
	const now = Math.floor(Date.now() / 1000);
	const payload = { ...good, iss: CI_ISSUER, aud: CI_AUDIENCE, iat: now, exp: now + 300 };
	const refused: [string, () => Promise<unknown>][] = [
		['signed by another key under the trusted kid', () => verify(good, { key: otherKey })],
		['expired', () => verify(good, { exp: now - 120 })],
		['not yet valid', () => verify(good, { nbf: now + 600 })],
		[
			'alg none, no signature',
			() => verifyCiToken(`Bearer ${b64({ alg: 'none', kid: 'k1' })}.${b64(payload)}.`, keys)
		],
		[
			'HS256 keyed with the trusted public key (algorithm confusion)',
			() => verify(good, { alg: 'HS256', key: publicPem })
		],
		[
			'the trusted signature moved onto other claims',
			async () => {
				const [h, , sig] = (await sign(good)).split('.');
				return verifyCiToken(`Bearer ${h}.${b64({ ...payload, run_id: '2' })}.${sig}`, keys);
			}
		]
	];
	for (const [why, r] of refused) {
		const out = await r().then(
			(v) => ({ v }),
			(e: Error) => ({ e })
		);
		expect('e' in out ? out.e.message : `accepted: ${why}`).toMatch(/untrusted/);
	}
});
