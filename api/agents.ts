import type { BetterAuthPlugin } from 'better-auth';
import { createAuthEndpoint, sessionMiddleware } from 'better-auth/api';
import * as z from 'zod';

type Grant = {
	clientId: string;
	resources?: string[] | null;
	createdAt: Date;
};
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
					const newest = { field: 'createdAt', direction: 'desc' as const };
					const [consents, tokens] = await Promise.all([
						adapter.findMany<Grant>({ model: 'oauthConsent', where: [mine], limit: ALL }),
						// A renewed token is marked revoked, so this is the current one of each sign-in.
						adapter.findMany<Grant>({
							model: 'oauthRefreshToken',
							where: [mine, { field: 'revoked', value: null }],
							sortBy: newest,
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
					const list = ids.map((client): ConnectedAgent => {
						const consent = consents.find((c) => c.clientId === client);
						const held = tokens.filter((t) => t.clientId === client);
						const urls = [consent, ...held].flatMap((g) => g?.resources ?? []);
						return {
							client,
							name: clients.find((c) => c.clientId === client)?.name || 'An app',
							reach: [...new Set(urls.map((url) => environments[url] ?? url))],
							approved: consent?.createdAt ?? null,
							used: held[0]?.createdAt ?? null
						};
					});
					const last = (a: ConnectedAgent) => Number(a.used ?? a.approved ?? 0);
					return ctx.json(list.sort((a, b) => last(b) - last(a)));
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
