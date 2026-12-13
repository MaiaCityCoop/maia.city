import { createHash, randomBytes } from 'node:crypto';
// I-11, I-305: a person proves it is them, now, with their passkey: a release signature and a role
// change (a step-up). One place reads the person's passkeys, builds the WebAuthn options for a
// challenge and verifies the assertion, from live's own page only (I-304). Passkeys live only in
// the account system (live).
import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import { config } from '../config';
import { one, OpError, type OpContext } from './registry';

export const CHALLENGE_MS = 5 * 60_000;

type Key = {
	id: string;
	publicKey: string;
	credentialID: string;
	counter: number;
	transports: string | null;
};

/** The person's passkeys (one credential when given). Without a passkey table: no_passkeys. */
export async function passkeysOf(ctx: OpContext, userId: string, credential?: string) {
	return ctx.db
		.query<Key>(
			`SELECT id, "publicKey", "credentialID", counter, transports FROM passkey
			 WHERE "userId" = $1 AND ($2::text IS NULL OR "credentialID" = $2)`,
			[userId, credential ?? null]
		)
		.catch(() => {
			throw new OpError(400, 'no_passkeys: this environment holds no passkeys');
		});
}

/** What the browser's startAuthentication takes, for the person's own passkeys. */
export async function passkeyOptions(ctx: OpContext, challenge: string) {
	const keys = await passkeysOf(ctx, ctx.user.id);
	if (!keys.length) throw new OpError(400, 'no_passkeys');
	return {
		challenge,
		rpId: config.rpID,
		timeout: CHALLENGE_MS,
		userVerification: 'required',
		allowCredentials: keys.map((k) => ({
			id: k.credentialID,
			type: 'public-key',
			...(k.transports ? { transports: k.transports.split(',') } : {})
		}))
	};
}

/**
 * Verifies the person's assertion over the challenge with their own passkey, user verified.
 * Answers the key and its new counter; the caller stores the counter with what it signed.
 */
export async function verifyPasskey(
	ctx: OpContext,
	challenge: string,
	response: Record<string, unknown>,
	/** The pages the ceremony may come from; each caller names its own (I-304). */
	{ expectedOrigin }: { expectedOrigin: string[] }
) {
	const [key] = await passkeysOf(ctx, ctx.user.id, String(response.id ?? ''));
	if (!key) throw new OpError(401, 'not_your_passkey');
	const v = await verifyAuthenticationResponse({
		response: response as never,
		expectedChallenge: challenge,
		expectedOrigin,
		expectedRPID: config.rpID,
		credential: {
			id: key.credentialID,
			publicKey: new Uint8Array(Buffer.from(key.publicKey, 'base64')),
			counter: key.counter
		},
		requireUserVerification: true
	}).catch((e: Error) => {
		throw new OpError(401, `bad_signature: ${e.message}`);
	});
	if (!v.verified) throw new OpError(401, 'bad_signature');
	return { key, newCounter: v.authenticationInfo.newCounter };
}

function challengeOf(digest: string, nonce: string) {
	return createHash('sha256')
		.update(Buffer.from(digest + nonce, 'hex'))
		.digest('base64url');
}

export type ReviewChallenge = {
	digest: string;
	challenge: string | null;
	nonce: string | null;
	challenge_user: string | null;
	challenge_expires: string | null;
};
export async function issueReview(ctx: OpContext, current: string, digest?: string) {
	if (digest !== current) throw new OpError(400, 'stale_review');
	const nonce = randomBytes(16).toString('hex');
	return { ...(await passkeyOptions(ctx, challengeOf(current, nonce))), digest: current, nonce };
}
export async function verifyReview(
	t: OpContext,
	r: ReviewChallenge,
	response: Record<string, unknown>
) {
	if (
		!r.challenge ||
		!r.nonce ||
		r.challenge_user !== t.user.id ||
		!r.challenge_expires ||
		new Date(r.challenge_expires).getTime() <= Date.now() ||
		r.challenge !== challengeOf(r.digest, r.nonce)
	)
		throw new OpError(400, 'no_challenge: ask for a new one');
	const { key, newCounter } = await verifyPasskey(t, r.challenge, response, {
		expectedOrigin: config.signOrigins
	});
	await one(
		t.db.query(
			'UPDATE passkey SET counter=$2 WHERE id=$1 AND counter=$3 AND "userId"=$4 RETURNING id',
			[key.id, newCounter, key.counter, t.user.id]
		),
		'stale_passkey'
	);
	return key.credentialID;
}
