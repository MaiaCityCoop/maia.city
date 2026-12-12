// Calling live's /ci ops from a workflow job with its GitHub OIDC token. Shared by the gate runner
// and CI's report job (I-68). No package imports: the report job never runs `bun install`.
import { LIVE_API_URL } from '../api/urls';
/** A /ci/:op call live answered with an error. */
export class OpCallError extends Error {
	constructor(
		readonly op: string,
		readonly status: number,
		readonly code: string
	) {
		super(`${op}: ${status} ${code}`);
	}
}

export const LIVE = process.env.MAIA_GATE_API ?? LIVE_API_URL;

/** I-246: a cached token is fetched again once it has fewer than this many seconds left. */
export const TOKEN_MARGIN_S = 90;
let cached: { audience: string; value: string; exp: number } | undefined;

/** The expiry (epoch seconds) a JWT names, or 0 when it names none. */
const expiry = (jwt: string) => {
	try {
		const body = JSON.parse(Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString());
		return typeof body.exp === 'number' ? body.exp : 0;
	} catch {
		return 0; // An unreadable token is treated as expired: the next call fetches a new one.
	}
};

/**
 * A GitHub Actions OIDC token for live (audience maia.city), still valid for at least
 * TOKEN_MARGIN_S. I-246: GitHub's tokens live 5 minutes, so a job never holds one: it asks here
 * before each call, and gets the cached token until it nears its expiry.
 */
export async function oidcToken(audience = 'maia.city'): Promise<string> {
	if (cached?.audience === audience && cached.exp - TOKEN_MARGIN_S > Date.now() / 1000)
		return cached.value;
	const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
	const bearer = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
	if (!url || !bearer) throw new Error('No OIDC token: the job needs permissions id-token: write');
	const res = await fetch(`${url}&audience=${encodeURIComponent(audience)}`, {
		headers: { authorization: `Bearer ${bearer}` }
	});
	if (!res.ok) throw new Error(`OIDC token request failed: ${res.status}`);
	const value = ((await res.json()) as { value: string }).value;
	cached = { audience, value, exp: expiry(value) };
	return value;
}

/** Runs one CI op on live; throws OpCallError with live's error code. */
export async function call<T>(token: string, op: string, input: object): Promise<T> {
	const res = await fetch(`${LIVE}/ci/${op}`, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify(input)
	});
	const body = (await res.json().catch(() => {
		throw new OpCallError(op, res.status, 'invalid_json');
	})) as T & { error?: string };
	if (!res.ok) throw new OpCallError(op, res.status, body?.error ?? '');
	return body;
}

/** I-246: runs one CI op on live with a token that is valid now, however long the job has run. */
export async function callLive<T>(op: string, input: object): Promise<T> {
	return call<T>(await oidcToken(), op, input);
}
