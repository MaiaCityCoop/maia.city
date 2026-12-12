// I-11: the one human step before live is a passkey signature over a tested release. When next
// passes its smoke check, CI moves the tested intents to Proposal and opens a release for that
// next commit. A person (never an agent) signs it from the Proposal column: live issues a
// WebAuthn challenge bound to the release (next commit and intents) and verifies the assertion
// against that person's registered passkey. Promotion through the outbox and the live deploy both require a signed commit.
import { beforeAll, expect, test } from 'bun:test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { CiClaims } from '../api/ci';
import type { User } from '../api/identity';
import { claims } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

let app: { request: (path: string) => Promise<Response> };
let origin = '';
let rpID = '';

const person: User = { id: 'u-sam', name: 'Sam', role: 'admin', liveRole: 'admin', agent: false };
const agent: User = { ...person, agent: true };
const other: User = { id: 'u-eve', name: 'Eve', role: 'admin', liveRole: 'admin', agent: false };
const { run, ci, sql } = useLocal('release', { as: person });

beforeAll(async () => {
	app = (await import('../api/index')).app as never;
	const { config } = await import('../api/config');
	origin = config.passkeyOrigins[0]!;
	rpID = config.rpID;
	// Live's passkey table (Better Auth's model); environments without accounts lack it.
	await sql(`CREATE TABLE IF NOT EXISTS passkey (
		id text PRIMARY KEY, name text, "publicKey" text NOT NULL, "userId" text NOT NULL,
		"credentialID" text NOT NULL, counter integer NOT NULL, "deviceType" text, "backedUp" boolean,
		transports text, "createdAt" timestamptz, aaguid text)`);
});

const b64u = (b: Buffer | Uint8Array) => Buffer.from(b).toString('base64url');

/** A software passkey: an ES256 key whose COSE public key is stored as Better Auth stores it. */
async function passkeyFor(user: User, credential: string) {
	const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
	const jwk = publicKey.export({ format: 'jwk' });
	const x = Buffer.from(jwk.x!, 'base64url');
	const y = Buffer.from(jwk.y!, 'base64url');
	// COSE_Key {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y} in CBOR.
	const cose = Buffer.concat([
		Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]),
		x,
		Buffer.from([0x22, 0x58, 0x20]),
		y
	]);
	await sql(
		`INSERT INTO passkey (id, "publicKey", "userId", "credentialID", counter) VALUES ($1, $2, $3, $4, 0)`,
		[`pk-${credential}`, cose.toString('base64'), user.id, credential]
	);
	let counter = 0;
	/** The assertion a browser would return for this challenge. */
	return (challenge: string, at = origin) => {
		const authData = Buffer.concat([
			createHash('sha256').update(rpID).digest(),
			Buffer.from([0x05]), // user present + user verified
			Buffer.from([0, 0, 0, ++counter])
		]);
		const clientDataJSON = Buffer.from(
			JSON.stringify({ type: 'webauthn.get', challenge, origin: at, crossOrigin: false })
		);
		const signed = Buffer.concat([authData, createHash('sha256').update(clientDataJSON).digest()]);
		return {
			id: credential,
			rawId: credential,
			type: 'public-key',
			clientExtensionResults: {},
			response: {
				authenticatorData: b64u(authData),
				clientDataJSON: b64u(clientDataJSON),
				signature: b64u(sign('sha256', signed, { key: privateKey, dsaEncoding: 'der' }))
			}
		};
	};
}

const next = (sha: string): CiClaims => claims.main(sha, { branch: 'next', runId: 'r-next' });

/** A merged intent being checked on next, as the pipeline leaves it (I-78). */
async function tested(title: string, mergeSha: string) {
	const i = await run('intent.create', { title }, person);
	await sql(`UPDATE intent SET state = 'merged', merge_sha = $2, next_at = now() WHERE id = $1`, [
		i.id,
		mergeSha
	]);
	return i.id as string;
}

test('a green next moves tested intents to Proposal and opens one release for that commit', async () => {
	const a = await tested('First', 'a'.repeat(40));
	const b = await tested('Second', 'b'.repeat(40));
	const r = await ci(
		'state.propose',
		{ shas: ['a'.repeat(40), 'b'.repeat(40)] },
		next('1'.repeat(40))
	);
	expect(r.release).toBeTruthy();
	for (const id of [a, b])
		expect((await run('intent.get', { intent: id }, person)).state).toBe('proposal');
	const pending = await run('release.pending', {}, person);
	expect(pending.next_sha).toBe('1'.repeat(40));
	expect(pending.intents.map((i: { title: string }) => i.title).sort()).toEqual([
		'First',
		'Second'
	]);
	// Only next proposes; only CI calls it.
	await expect(
		ci(
			'state.propose',
			{ shas: [] },
			{ ...next('2'.repeat(40)), ref: 'refs/heads/main', branch: 'main' }
		)
	).rejects.toThrow();
	await expect(run('state.propose', { shas: [] }, person)).rejects.toThrow('forbidden');
});

test('agents cannot ask for a signing challenge or sign', async () => {
	const pending = await run('release.pending', {}, person);
	await expect(run('release.challenge', { release: pending.id }, agent)).rejects.toThrow(
		'humans_only'
	);
	await expect(
		run('release.sign', { release: pending.id, response: { id: 'x' } }, agent)
	).rejects.toThrow('humans_only');
});

test('a passkey signature binds the release; anything else is refused', async () => {
	const pending = await run('release.pending', {}, person);
	const sam = await passkeyFor(person, 'cred-sam');
	const eve = await passkeyFor(other, 'cred-eve');

	const opts = await run('release.challenge', { release: pending.id }, person);
	expect(opts.rpId).toBe(rpID);
	expect(opts.userVerification).toBe('required');
	expect(opts.allowCredentials.map((c: { id: string }) => c.id)).toEqual(['cred-sam']);
	// The challenge is the hash of the release's digest and a fresh nonce.
	expect(opts.challenge).toBe(
		b64u(
			createHash('sha256')
				.update(Buffer.concat([Buffer.from(opts.digest, 'hex'), Buffer.from(opts.nonce, 'hex')]))
				.digest()
		)
	);

	// Another person's passkey, a wrong origin or a made-up challenge does not sign it.
	await expect(
		run('release.sign', { release: pending.id, response: eve(opts.challenge) }, person)
	).rejects.toThrow();
	await expect(
		run(
			'release.sign',
			{ release: pending.id, response: sam(opts.challenge, 'https://evil.example') },
			person
		)
	).rejects.toThrow();
	await expect(
		run('release.sign', { release: pending.id, response: sam(b64u(Buffer.alloc(32))) }, person)
	).rejects.toThrow();

	const fresh = await run('release.challenge', { release: pending.id }, person);
	const ok = await run(
		'release.sign',
		{ release: pending.id, response: sam(fresh.challenge) },
		person
	);
	expect(ok.signed_by).toBe('Sam');
	// The challenge is used up: the same assertion cannot sign twice.
	await expect(
		run('release.sign', { release: pending.id, response: sam(fresh.challenge) }, person)
	).rejects.toThrow();

	// Anyone can check it; the deploy and the promotion read this.
	const status = await (await app.request(`/release/${'1'.repeat(40)}`)).json();
	expect([status.signed, status.signed_by, status.next_sha]).toEqual([true, 'Sam', '1'.repeat(40)]);
	expect(status.assertion.response.signature).toBeTruthy();
	const unsigned = await (await app.request(`/release/${'9'.repeat(40)}`)).json();
	expect(unsigned.signed).toBe(false);
	const latest = await (await app.request('/release/signed')).json();
	expect(latest.next_sha).toBe('1'.repeat(40));
	const signedIntent = await run('intent.get', { intent: pending.intents[0].id }, person);
	expect(
		signedIntent.trace.some((t: { title: string }) => /signed for live by Sam/i.test(t.title))
	).toBe(true);
	// I-78: signed, the release to live is running: its intents are Shipping.
	expect(signedIntent.state).toBe('shipping');
});

test('a later green next opens a new release; an older unsigned one is replaced', async () => {
	await tested('Third', 'c'.repeat(40));
	const first = await ci('state.propose', { shas: ['c'.repeat(40)] }, next('3'.repeat(40)));
	await tested('Fourth', 'd'.repeat(40));
	const second = await ci('state.propose', { shas: ['d'.repeat(40)] }, next('4'.repeat(40)));
	expect(second.release).not.toBe(first.release);
	const pending = await run('release.pending', {}, person);
	expect(pending.id).toBe(second.release);
	// It carries everything in Proposal; what was signed before is Shipping and not signed again.
	expect(pending.intents.map((i: { title: string }) => i.title).sort()).toEqual([
		'Fourth',
		'Third'
	]);
	await expect(run('release.challenge', { release: first.release }, person)).rejects.toThrow();
});

test('the pipeline is wired: CI proposes, live promotes signed releases, live checks', () => {
	const runner = readFileSync(new URL('../scripts/gate-runner.ts', import.meta.url), 'utf8');
	expect(runner).toMatch(/'state\.propose'/);
	expect(readFileSync('api/ops/release.ts', 'utf8')).toMatch(
		/do: 'promote', to: 'live', sha: r.next_sha/
	);
	expect(readFileSync('api/outbox/github.ts', 'utf8')).toContain('latestSigned');
	const deploy = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
	expect(deploy).toMatch(/scripts\/check-release\.ts/);
	const board = readFileSync(new URL('../src/lib/IntentBoard.svelte', import.meta.url), 'utf8');
	expect(board).toMatch(/SignRelease/);
	const button = readFileSync(new URL('../src/lib/SignRelease.svelte', import.meta.url), 'utf8');
	expect(button).toMatch(/startAuthentication\(/);
	expect(button).toMatch(/'release\.sign'/);
});
