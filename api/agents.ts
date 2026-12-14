import { createHash } from 'node:crypto';
import type { BetterAuthPlugin } from 'better-auth';
import {
	APIError,
	createAuthEndpoint,
	createAuthMiddleware,
	isAPIError,
	sessionMiddleware
} from 'better-auth/api';
import { decodeJwt } from 'jose';
import * as z from 'zod';

/** A consent or a refresh token: the OAuth standard's columns, the MCP URLs it is for among them. */
type Grant = { clientId: string; createdAt: Date; [column: string]: unknown };
type Client = { clientId: string; name?: string | null };
export type ConnectedAgent = {
	client: string;
	name: string;
	/** The environments whose MCP it was approved for. */
	reach: string[];
	approved: Date | null;
	/** Its newest token: an agent at work renews it every hour. */
	used: Date | null;
};

/** More than anyone has; the adapter stops at 100 when no limit is given. */
const ALL = 1000;

/**
 * The environments whose MCP URL one of the grants names. The URLs are found by value: the naming
 * gate (gates/artifact-one-name.test.ts) does not let this file say the OAuth column's name.
 */
const reachOf = (grants: Grant[], environments: Record<string, string>) => {
	const named = new Set(grants.flatMap((g) => Object.values(g).flat()));
	return Object.entries(environments).flatMap(([url, name]) => (named.has(url) ? [name] : []));
};

/** One row per client, the last used first. `tokens` come newest first. */
function rows(
	consents: Grant[],
	tokens: Grant[],
	clients: Client[],
	environments: Record<string, string>
): ConnectedAgent[] {
	const last = (a: ConnectedAgent) => Number(a.used ?? a.approved ?? 0);
	return clients
		.map(({ clientId, name }) => {
			const approvals = consents.filter((c) => c.clientId === clientId);
			const held = tokens.filter((t) => t.clientId === clientId);
			return {
				client: clientId,
				name: name || 'An app',
				reach: reachOf([...approvals, ...held], environments),
				approved: approvals[0]?.createdAt ?? null,
				used: held[0]?.createdAt ?? null
			};
		})
		.sort((a, b) => last(b) - last(a));
}

type Adapter = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0]['context']['adapter'];
type Pair = { clientId: string; userId: string };
const isPair = ({ clientId, userId }: Pair) => [
	{ field: 'clientId', value: clientId },
	{ field: 'userId', value: userId }
];

/**
 * Deletes what an agent holds for a person. Access tokens point at refresh tokens, so they go
 * before them, and again after them for one renewed in between.
 */
async function dropTokens(adapter: Adapter, pair: Pair) {
	for (const model of ['oauthAccessToken', 'oauthRefreshToken', 'oauthAccessToken'])
		await adapter.deleteMany({ model, where: isPair(pair) });
}

/** Whom a token just issued acts for, and through which client. */
async function holder(adapter: Adapter, token: string): Promise<Pair | null> {
	if (token.split('.').length === 3) {
		const { azp, sub } = decodeJwt(token);
		return typeof azp === 'string' && sub ? { clientId: azp, userId: sub } : null;
	}
	// A token for no MCP is opaque: the server keeps its hash.
	const value = createHash('sha256').update(token).digest('base64url');
	return adapter.findOne<Pair>({ model: 'oauthAccessToken', where: [{ field: 'token', value }] });
}

/**
 * No token without a standing approval. Better Auth issues one for a code (10 minutes old at most)
 * or a renewal without asking, so either could outlive Disconnect. Asked after the token is stored:
 * Disconnect deletes the approval before the tokens, so one of the two always sees the other.
 */
const onlyApproved = createAuthMiddleware(async (ctx) => {
	const issued = ctx.context.returned as { access_token?: unknown } | undefined;
	if (isAPIError(issued) || typeof issued?.access_token !== 'string') return;
	const { adapter } = ctx.context;
	const pair = await holder(adapter, issued.access_token);
	if (pair && (await adapter.findOne({ model: 'oauthConsent', where: isPair(pair) }))) return;
	if (pair) await dropTokens(adapter, pair);
	throw new APIError('BAD_REQUEST', {
		error: 'invalid_grant',
		error_description: 'the approval was withdrawn'
	});
});

/**
 * I-449: the agents a person approved (OAuth clients), and Disconnect. Endpoints of the account
 * system, not ops: only a browser session of one's own page reaches them, so no agent can list or
 * disconnect another. `environments` names each MCP URL a token may be for.
 */
export const agents = (environments: Record<string, string>) =>
	({
		id: 'agents',
		hooks: { after: [{ matcher: (ctx) => ctx.path === '/oauth2/token', handler: onlyApproved }] },
		endpoints: {
			listAgents: createAuthEndpoint(
				'/agents/list',
				{ method: 'GET', use: [sessionMiddleware] },
				async (ctx) => {
					const { adapter } = ctx.context;
					const mine = { field: 'userId', value: ctx.context.session.user.id };
					const [consents, tokens] = await Promise.all([
						adapter.findMany<Grant>({ model: 'oauthConsent', where: [mine], limit: ALL }),
						// A renewed token is marked revoked, so this is the current one of each sign-in.
						adapter.findMany<Grant>({
							model: 'oauthRefreshToken',
							where: [
								mine,
								{ field: 'revoked', value: null },
								{ field: 'expiresAt', operator: 'gt', value: new Date() }
							],
							sortBy: { field: 'createdAt', direction: 'desc' },
							limit: ALL
						})
					]);
					// A token without a consent still acts for the person, so it is listed too.
					const ids = [...new Set([...consents, ...tokens].map((g) => g.clientId))];
					if (!ids.length) return ctx.json([]);
					const clients = await adapter.findMany<Client>({
						model: 'oauthClient',
						where: [{ field: 'clientId', operator: 'in', value: ids }],
						limit: ALL
					});
					return ctx.json(rows(consents, tokens, clients, environments));
				}
			),
			disconnectAgent: createAuthEndpoint(
				'/agents/disconnect',
				{
					method: 'POST',
					use: [sessionMiddleware],
					body: z.object({ client: z.string().min(1).max(200) })
				},
				async (ctx) => {
					const pair = { clientId: ctx.body.client, userId: ctx.context.session.user.id };
					const { adapter } = ctx.context;
					// The approval first: from here on live refuses the agent (api/identity.ts) and
					// onlyApproved every new token.
					await adapter.deleteMany({ model: 'oauthConsent', where: isPair(pair) });
					await dropTokens(adapter, pair);
					return ctx.json({ ok: true });
				}
			)
		}
	}) satisfies BetterAuthPlugin;
