// I-461: the front door and the versions behind it. The public function forwards every request to
// the version the pointer names (delivery/door.ts) and signs what it forwards; a version installed
// under a second name answers nothing else. So a version that is not active, not finished or only
// remembered by Neon's routing never runs a request. Pure: the door, the API and the delivery share it.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const PROOF = 'x-maia-door';
/** On a refusal: the version ran nothing, so the same request may be sent again. */
export const REFUSED = 'x-maia-door-refused';
/** On every answer of a version: without it, something else answered under its name. */
export const ANSWERED = 'x-maia-door-answered';
const FRESH_MS = 30_000;

/**
 * What Neon sets on the public address and the hop would overwrite or lose, so it travels in the
 * proof. Better Auth limits by x-forwarded-for. The trigger id marks Neon's own schedule calls; Neon
 * strips a caller's copy before the door, which could not tell the two apart (I-466).
 */
export const FORWARDED = [
	'x-forwarded-for',
	'x-forwarded-host',
	'x-forwarded-proto',
	'x-real-ip',
	'forwarded',
	'x-neon-trigger-invocation-id'
] as const;

// Not strict: a delivery replaces the door after the version, and an undo brings an older version
// behind a newer door. What one side does not know is ignored, what it misses counts as not sent.
const claims = z.object({
	at: z.number().int(),
	method: z.string(),
	path: z.string(),
	origin: z.url(),
	commit: z.string().regex(/^[a-f0-9]{40}$/),
	bundle: z.string().regex(/^[a-f0-9]{64}$/),
	forwarded: z.record(z.string(), z.string().nullable())
});
export type Proof = z.infer<typeof claims>;
export type Version = Pick<Proof, 'commit' | 'bundle'>;

/** Both sides derive it from the environment's Realtime secret, which the delivery hands to each. */
export function doorKey(secret: string, env: string) {
	if (!secret) throw Error('Missing door credential');
	return createHmac('sha256', secret)
		.update('maia.city/front-door/key/v1\0' + env)
		.digest('hex');
}
/** Names a key without giving it away: whether two sides hold the same one. */
export const keyId = (key: string) =>
	createHmac('sha256', key).update('maia.city/front-door/key-id/v1').digest('hex');
const mark = (key: string, body: string) =>
	createHmac('sha256', key)
		.update('maia.city/front-door/request/v1\0')
		.update(body)
		.digest('base64url');

export const pathOf = (url: string) => {
	const { pathname, search } = new URL(url);
	return pathname + search;
};

export function signProof(key: string, proof: Proof) {
	const body = Buffer.from(JSON.stringify(proof)).toString('base64url');
	return body + '.' + mark(key, body);
}

/** The proof, if this key signed it just now for exactly this request; null otherwise. */
export function readProof(key: string, request: Request, now = Date.now()): Proof | null {
	const [body = '', signature = '', ...more] = (request.headers.get(PROOF) ?? '').split('.');
	const expected = Buffer.from(mark(key, body));
	const given = Buffer.from(signature);
	if (more.length || given.length !== expected.length || !timingSafeEqual(given, expected))
		return null;
	const proof = claims.parse(JSON.parse(Buffer.from(body, 'base64url').toString()));
	const fresh = Math.abs(now - proof.at) < FRESH_MS;
	return fresh && proof.method === request.method && proof.path === pathOf(request.url)
		? proof
		: null;
}

type Serve = (request: Request) => Response | Promise<Response>;

/** The API as a version behind the door: the app sees the public address and the real caller. */
export function behindDoor(key: string, own: Version, serve: Serve, now = Date.now): Serve {
	return async (request) => {
		const proof = readProof(key, request, now());
		if (!proof || proof.commit !== own.commit || proof.bundle !== own.bundle)
			return Response.json(
				{ error: 'not_this_version' },
				{ status: 421, headers: { [REFUSED]: '1', 'cache-control': 'no-store' } }
			);
		const headers = new Headers(request.headers);
		headers.delete(PROOF);
		for (const name of FORWARDED) {
			const value = proof.forwarded[name] ?? null;
			if (value === null) headers.delete(name);
			else headers.set(name, value);
		}
		const init: RequestInit & { duplex: 'half' } = {
			method: request.method,
			headers,
			body: request.body,
			signal: request.signal,
			redirect: 'manual',
			duplex: 'half'
		};
		const answer = await serve(new Request(proof.origin + proof.path, init));
		const told = new Headers(answer.headers);
		told.set(ANSWERED, own.bundle);
		return new Response(answer.body, { status: answer.status, headers: told });
	};
}
