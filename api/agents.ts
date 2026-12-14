import type { BetterAuthPlugin } from 'better-auth';
import { createAuthEndpoint, sessionMiddleware } from 'better-auth/api';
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

/** The environments whose MCP URL one of the grants names. */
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

/**
 * I-449: the agents a person approved (OAuth clients), and Disconnect. Endpoints of the account
 * system, not ops: only a browser session of one's own page reaches them, so no agent can list or
 * disconnect another. `environments` names each MCP URL a token may be for.
 */
export const agents = (environments: Record<string, string>) =>
	({
		id: 'agents',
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
							where: [mine, { field: 'revoked', value: null }],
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
					const where = [
						{ field: 'clientId', value: ctx.body.client },
						{ field: 'userId', value: ctx.context.session.user.id }
					];
					// The consent first: api/identity.ts refuses the agent on live from here on. Access
					// tokens point at refresh tokens, so they go before them, and again after them for
					// one renewed in between.
					for (const model of [
						'oauthConsent',
						'oauthAccessToken',
						'oauthRefreshToken',
						'oauthAccessToken'
					])
						await ctx.context.adapter.deleteMany({ model, where });
					return ctx.json({ ok: true });
				}
			)
		}
	}) satisfies BetterAuthPlugin;
