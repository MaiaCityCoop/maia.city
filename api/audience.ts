// Live trusts only live. Every environment has its own token audience, and a session on
// the account system is bound at sign-in to the environment whose page made it: the origin the
// passkey signed (clientDataJSON), never a header a script can set. A token is minted only for
// that session's audience, so unsigned code (next, previews, localhost) never holds a credential
// that acts on live. Pure: free of runtime env, so gates and config read the same rules.
import { LIVE_ORIGIN, STAGING_ORIGIN } from './urls';

export type Audience = `maia-city:${'live' | 'staging' | 'local'}`;

/** The audience of an environment's tokens: live, staging (next, main, previews) or local. */
export function audienceFor(env: string): Audience {
	if (env === 'live') return 'maia-city:live';
	if (env === 'localhost') return 'maia-city:local';
	return 'maia-city:staging';
}

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/;
export const isLocalOrigin = (origin: string) => LOCAL_ORIGIN.test(origin);

/**
 * The audience a session made on this page origin is bound to. `own` is the account system's own
 * page and audience (APP_ORIGIN in local tests). Any other origin binds nothing: no session.
 */
export function sessionAudience(
	origin: string | null | undefined,
	own: { origin?: string; audience: Audience }
): Audience | null {
	if (!origin) return null;
	if (origin === LIVE_ORIGIN) return audienceFor('live');
	if (own.origin && origin === own.origin) return own.audience;
	if (origin === STAGING_ORIGIN) return audienceFor('next');
	if (isLocalOrigin(origin)) return audienceFor('localhost');
	return null;
}

/** The origin a WebAuthn response says its page had; the authenticator signs it on sign-in. */
export function clientDataOrigin(body: unknown): string | null {
	const data = (body as { response?: { response?: { clientDataJSON?: unknown } } } | null)?.response
		?.response?.clientDataJSON;
	if (typeof data !== 'string') return null;
	try {
		const origin = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'))?.origin;
		return typeof origin === 'string' ? origin : null;
	} catch {
		return null;
	}
}

/** Pages where sign-in passkey ceremonies run: live and next (a passkey's RP is maia.city). */
export const passkeyOriginsFor = (appOrigin?: string) =>
	appOrigin ? [appOrigin] : [LIVE_ORIGIN, STAGING_ORIGIN];

/** The one page that may collect a release signature: live's own (no staging origin). */
export const signOriginsFor = (appOrigin?: string) => (appOrigin ? [appOrigin] : [LIVE_ORIGIN]);

/**
 * What a session bound to another environment may still ask the account system: who it is, a
 * token for its own audience, a hand-off to localhost (a local session), signing out and signing
 * in anew (a new session is bound by its own passkey). Nothing that changes the account or
 * grants access (OAuth consent, email, passkeys, deletion).
 */
export const FOREIGN_SESSION_PATHS: ReadonlySet<string> = new Set([
	'/get-session',
	'/token',
	'/sign-out',
	'/handoff/create',
	'/passkey/generate-authenticate-options',
	'/passkey/verify-authentication'
]);
