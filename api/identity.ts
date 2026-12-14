import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import type { MiddlewareHandler } from 'hono';
import { CONFIRMED_SQL } from './agent-names';
import { onceAllowed } from './arrivals';
import { config } from './config';
import { getAdapters, type Database } from './adapters';
import { CITIZEN_SQL } from './ops/citizen';
import { ensureMemberIdentity } from './ops/identities';

export type Role = 'admin' | 'traveler';
/** I-308: a principal that is no person: in no group (api/access), so it is granted nothing. */
export type System = 'system';
export type User = {
	id: string;
	name: string;
	role: Role | System;
	liveRole: Role | System;
	agent: boolean;
	/**
	 * Agents only: the OAuth client that acts for the account (e.g. 'Claude Code'), where its name is
	 * proven: by the person (I-443) or by the server itself (avenMAIA). Access goes by it, so a name
	 * the client merely gave itself never stands here; that one is `label`.
	 */
	client?: string | null;
	/** Agents only: what the client calls itself, for records. It opens nothing. */
	label?: string | null;
	/** Agents only: the MCP session (Mcp-Session-Id) of this request. */
	session?: string | null;
	/**
	 * I-459: avenMAIA's own turn inside live, and what the person wrote in it. Only api/ops/maia.ts
	 * sets it; no token, client name or header can.
	 */
	words?: string;
	/** I-133: a running subscription in this environment. Not a token claim: live cannot know it. */
	citizen?: boolean;
	/** I-146: the verified email live's token carries (level 2); null without one. */
	email?: string | null;
};
/**
 * I-410: Bindings are what the caller of app.fetch hands in. Deployed, nobody hands any; a test
 * passes the key set its CI tokens are signed with.
 */
export type AppEnv = {
	Bindings: { ciKeys?: JWTVerifyGetKey };
	Variables: { user: User };
};

const jwks = createRemoteJWKSet(new URL(`${config.authUrl}/api/auth/jwks`), {
	cacheMaxAge: 10 * 60_000
});
const asRole = (v: unknown): Role => (v === 'admin' ? 'admin' : 'traveler');

/**
 * Browser sessions: live's JWT for this environment's app. I-304: only this environment's audience
 * (config.audience); a token minted for another environment is refused.
 */
export const resolveUser = (authorization: string | undefined) =>
	resolve(authorization, config.audience);

/** Agents: live's OAuth access token, bound to this environment's MCP URL. */
export const resolveAgent = (authorization: string | undefined) =>
	resolve(authorization, config.mcpUrl);

/**
 * I-383: the one check every session and agent token passes. Live's signature by a key of its JWKS,
 * with the algorithm pinned (Better Auth's jwt plugin signs EdDSA; api/auth.ts sets no other), so
 * alg none, an HMAC signed with a public key or any other algorithm is refused; live's issuer; this
 * audience only; and the time claims (exp, nbf, iat) as jose checks them. Null for anything else.
 */
export const SESSION_TOKEN_ALGS = ['EdDSA'];
export async function verifyToken(
	token: string,
	audience: string,
	keys: JWTVerifyGetKey = jwks,
	issuer: string = config.authUrl
): Promise<JWTPayload | null> {
	try {
		const { payload } = await jwtVerify(token, keys, {
			issuer,
			audience,
			algorithms: SESSION_TOKEN_ALGS
		});
		return payload;
	} catch {
		return null;
	}
}

async function resolve(authorization: string | undefined, audience: string): Promise<User | null> {
	const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
	if (!token) return null;
	const claims = await verifyToken(token, audience);
	if (!claims) return null;
	const id = String(claims.sub);
	const name = String(claims.name ?? 'Traveler').slice(0, 40);
	const email =
		claims.email_verified === true && typeof claims.email === 'string'
			? claims.email.toLowerCase().slice(0, 320)
			: null;
	const { db } = getAdapters();
	const agent = claims.agent === true;
	const through = agent ? await agentClient(claims, config.isAccountSystem ? db : null) : null;
	if (agent && !through) return null;
	// In the account system the live role is read fresh; elsewhere it comes from the token.
	const liveRole = config.isAccountSystem
		? asRole(
				(
					await db.query<{ role: string }>('SELECT role FROM account_role WHERE user_id = $1', [id])
				)[0]?.role
			)
		: asRole(claims.role);
	const [here] = await db.query<{ role: Role | null; citizen: boolean }>(
		`SELECT (SELECT role FROM member WHERE user_id = $1) AS role,
		        EXISTS (SELECT 1 FROM billing_citizen c WHERE c.user_id = $1 AND ${CITIZEN_SQL('c')}) AS citizen`,
		[id]
	);
	// The live role is the role (I-465); only a localhost run may set its own over it.
	const role = (config.ownRoles && here?.role) || liveRole;
	const citizen = !!here?.citizen;
	const user: User = { id, name, liveRole, role, agent, client: null, ...through, citizen, email };
	onceAllowed(user, () => seen(db, { id, name, liveRole, email }));
	return user;
}

/** Notes that a person used this environment; their first time makes them an identity too (I-189). */
async function seen(db: Database, p: Pick<User, 'id' | 'name' | 'liveRole' | 'email'>) {
	const [row] = await db.query<{ inserted: boolean }>(
		`INSERT INTO member (user_id, name, live_role, email) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (user_id) DO UPDATE SET name = excluded.name, live_role = excluded.live_role,
		   email = COALESCE(excluded.email, member.email), last_seen = now()
		 RETURNING (xmax = 0) AS inserted`,
		[p.id, p.name, p.liveRole, p.email]
	);
	if (row?.inserted) await ensureMemberIdentity(db, p);
}

/**
 * The agent a token acts through: its registered name on live, its client id elsewhere. I-449: an
 * access token outlives Disconnect by up to an hour, so live (the account system) also asks whether
 * the person's approval still stands; null when it does not. I-443: a client picks its own name, so
 * that is its `label`; it is its `client` too once the person confirmed it (api/agent-names.ts).
 */
export async function agentClient(
	claims: Record<string, unknown>,
	approvals: Pick<Database, 'query'> | null
): Promise<{ client: string | null; label: string } | null> {
	const clientId = String(claims.azp ?? claims.client_id ?? '');
	if (!clientId) return null;
	// Elsewhere nobody can say what was confirmed on live.
	if (!approvals) return { client: null, label: clientId.slice(0, 200) };
	const rows = await approvals.query<{ name: string | null; confirmed: boolean }>(
		`SELECT c.name, (${CONFIRMED_SQL}) AS confirmed
		 FROM "oauthConsent" a JOIN "oauthClient" c ON c."clientId" = a."clientId"
		 WHERE a."clientId" = $1 AND a."userId" = $2 ORDER BY confirmed DESC LIMIT 1`,
		[clientId, String(claims.sub)]
	);
	if (!rows[0]) return null;
	const label = (rows[0].name || clientId).slice(0, 200);
	return { client: rows[0].confirmed ? label : null, label };
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
	const user = await resolveUser(c.req.header('authorization'));
	if (!user) return c.json({ error: 'unauthorized' }, 401);
	c.set('user', user);
	await next();
};
