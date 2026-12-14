// The account system. Only instantiated where config.isAccountSystem (Neon branch "live").
import { betterAuth } from 'better-auth';
import { emailOTP, jwt } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { mcp } from '@better-auth/mcp';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { config, LOCAL_API_URL, NEXT_API_URL } from './config';
import { clientDataOrigin, FOREIGN_SESSION_PATHS, sessionAudience } from './audience';
import { getAdapters } from './adapters';
import { agents } from './agents';
import { handoff } from './handoff';
import { isLastAdmin } from './ops/members';
import { emailClaims, sendCode } from './onboarding';
import { requiredCredential } from './services';

export type Role = 'admin' | 'traveler';

function displayName(raw: string | null | undefined): string {
	// Control characters (U+0000 to U+001F) are dropped one by one, not by a regex of them.
	const name = Array.from(raw ?? '')
		.filter((c) => c >= ' ')
		.join('')
		.trim()
		.slice(0, 40);
	return name || 'Traveler';
}

/** A live account's global role: the default in every environment. */
export async function accountRole(userId: string): Promise<Role> {
	const { rows } = await getAdapters().db.pool.query<{ role: Role }>(
		'SELECT role FROM account_role WHERE user_id = $1',
		[userId]
	);
	return rows[0]?.role ?? 'traveler';
}

/**
 * I-236: a person may delete their own account, but never the last admin: the city would be left
 * with nobody to sign a release. account_role goes with the user (ON DELETE CASCADE).
 */
export async function refuseLastAdmin(user: { id: string }): Promise<void> {
	if (await isLastAdmin(user.id))
		throw new APIError('BAD_REQUEST', {
			message: 'You are the last admin. Make someone else an admin first.'
		});
}

/** Every environment's MCP that live issues agent tokens for (the token audience), by name. */
const MCP_ENVIRONMENTS = {
	[config.mcpUrl]: 'live',
	[`${NEXT_API_URL}/mcp`]: 'next',
	[`${LOCAL_API_URL}/mcp`]: 'local'
};
const MCP_RESOURCES = Object.keys(MCP_ENVIRONMENTS);

const secret = requiredCredential('auth');

/**
 * I-304: a new session is bound to the environment whose page made it. A passkey sign-in tells it
 * by the origin the authenticator signed; the hand-off passes 'local' itself. Anything else makes
 * no session.
 */
function bindSession(session: Record<string, unknown>, body: unknown) {
	const audience =
		typeof session.audience === 'string'
			? session.audience
			: sessionAudience(clientDataOrigin(body), {
					origin: config.appOrigin,
					audience: config.audience
				});
	if (!audience) throw new APIError('FORBIDDEN', { message: 'Sign in from a Maia City page' });
	return { data: { ...session, audience } };
}

/** I-304: a token only ever carries the audience its session was bound to at sign-in. */
function tokenAudience(session: Record<string, unknown>): string {
	if (typeof session.audience === 'string' && session.audience.startsWith('maia-city:'))
		return session.audience;
	throw new APIError('UNAUTHORIZED', { message: 'session_unbound: sign in again' });
}

export const auth = betterAuth({
	appName: 'Maia City',
	baseURL: config.apiUrl,
	basePath: '/api/auth',
	secret,
	database: getAdapters().db.pool,
	trustedOrigins: (request) => {
		const origin = request?.headers.get('origin');
		return [
			...config.passkeyOrigins,
			...(origin && config.isAllowedOrigin(origin) ? [origin] : [])
		];
	},
	emailAndPassword: { enabled: false },
	// I-304: the environment a session was made for (see bindSession).
	session: { additionalFields: { audience: { type: 'string', required: false, input: false } } },
	// I-304: a session made on another environment's page may only learn who it is, get its own
	// token, hand off to localhost and sign out: nothing that acts on the account or grants access.
	hooks: {
		before: createAuthMiddleware(async (ctx) => {
			if (FOREIGN_SESSION_PATHS.has(ctx.path)) return;
			const s = await getSessionFromCtx(ctx);
			if (s && (s.session as { audience?: unknown }).audience !== config.audience)
				throw new APIError('FORBIDDEN', { message: 'session_foreign: sign in on this page' });
		})
	},
	// I-236: the profile page. Deleting needs a session younger than a day (Better Auth's freshAge).
	user: { deleteUser: { enabled: true, beforeDelete: refuseLastAdmin } },
	// I-236: a name typed on the profile page is cleaned like a new account's.
	databaseHooks: {
		session: {
			create: { before: async (session, ctx) => bindSession(session, ctx?.body) }
		},
		user: {
			update: {
				before: async (user) => ({
					data: 'name' in user ? { ...user, name: displayName(user.name) } : user
				})
			}
		}
	},
	rateLimit: { enabled: true, storage: 'database', window: 60, max: 60 },
	plugins: [
		passkey({
			rpID: config.rpID,
			rpName: 'Maia City',
			origin: config.passkeyOrigins,
			registration: {
				requireSession: false,
				resolveUser: ({ context }) => ({ id: crypto.randomUUID(), name: displayName(context) }),
				afterVerification: async ({ ctx, user }) => {
					const existing = await ctx.context.internalAdapter.findUserById(user.id);
					if (existing) return { userId: existing.id };
					const created = await ctx.context.internalAdapter.createUser(
						{ name: user.name, email: `${user.id}@passkey.invalid`, emailVerified: false },
						{ method: 'passkey' }
					);
					return { userId: created.id };
				}
			}
		}),
		// I-146 level 2: the passkey user adds an email on the same account by a code round trip
		// (request-email-change, then change-email). No sign-in or sign-up by email.
		emailOTP({
			sendVerificationOTP: sendCode,
			changeEmail: { enabled: true },
			disableSignUp: true,
			storeOTP: 'hashed'
		}),
		jwt({
			// I-304: tokens come from /token only, each for its session's audience.
			disableSettingJwtHeader: true,
			jwt: {
				issuer: config.apiUrl,
				expirationTime: '15m',
				definePayload: async ({ user, session }) => ({
					aud: tokenAudience(session),
					name: user.name,
					role: await accountRole(user.id),
					...emailClaims(user)
				})
			}
		}),
		handoff(),
		agents(MCP_ENVIRONMENTS),
		// Agents (e.g. Claude) sign in with OAuth: the user approves with their passkey on
		// maia.city, and the agent gets a short-lived token for one environment's MCP.
		mcp({
			resource: config.mcpUrl,
			resources: MCP_RESOURCES,
			clientRegistrationDefaultResources: MCP_RESOURCES,
			clientRegistrationAllowedResources: MCP_RESOURCES,
			loginPage: `${config.appOrigin}/login/`,
			consentPage: `${config.appOrigin}/consent/`,
			// MCP clients register themselves (RFC 7591); they get nothing until a user consents.
			allowDynamicClientRegistration: true,
			allowUnauthenticatedClientRegistration: true,
			// CLI agents (Claude Code, Cursor) register a loopback callback without saying they
			// are native apps; treat those as native, keep web clients strict.
			clientRegistrationDefaultApplicationType: 'infer',
			// Every environment reads name and live role from the token, like a browser JWT.
			customAccessTokenClaims: async ({ user }) =>
				user ? { name: user.name, role: await accountRole(user.id), agent: true } : {}
		})
	]
});
