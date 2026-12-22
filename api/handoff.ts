import type { BetterAuthPlugin } from 'better-auth';
import { createAuthEndpoint, sessionMiddleware, APIError } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import * as z from 'zod';
import { audienceFor, isLocalOrigin } from './audience';

/**
 * Local dev sign-in: passkeys are bound to the GitHub Pages site, so localhost
 * borrows the account. The live site (signed in) asks for a one-time code (60 s,
 * single use) for a localhost origin; localhost redeems it for a session bound to
 * the local audience: it signs localhost in, never live.
 */
export const handoff = () =>
	({
		id: 'handoff',
		endpoints: {
			createHandoff: createAuthEndpoint(
				'/handoff/create',
				{ method: 'POST', use: [sessionMiddleware], body: z.object({ returnTo: z.string() }) },
				async (ctx) => {
					const returnTo = ctx.body.returnTo.replace(/\/$/, '');
					if (!isLocalOrigin(returnTo))
						throw new APIError('BAD_REQUEST', { message: 'Only localhost may receive a hand-off' });
					const code = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
						'base64url'
					);
					await ctx.context.internalAdapter.createVerificationValue({
						identifier: `handoff:${code}`,
						value: ctx.context.session.user.id,
						expiresAt: new Date(Date.now() + 60_000)
					});
					return ctx.json({ url: `${returnTo}/#handoff=${code}` });
				}
			),
			redeemHandoff: createAuthEndpoint(
				'/handoff/redeem',
				{ method: 'POST', body: z.object({ code: z.string().min(20).max(100) }) },
				async (ctx) => {
					const v = await ctx.context.internalAdapter.consumeVerificationValue(
						`handoff:${ctx.body.code}`
					);
					if (!v || v.expiresAt < new Date())
						throw new APIError('UNAUTHORIZED', { message: 'Hand-off code expired' });
					const user = await ctx.context.internalAdapter.findUserById(v.value);
					if (!user) throw new APIError('UNAUTHORIZED', { message: 'Unknown account' });
					// Localhost gets a local session; it can never mint a token for live.
					const session = await ctx.context.internalAdapter.createSession(user.id, false, {
						audience: audienceFor('localhost')
					});
					if (!session) throw new APIError('INTERNAL_SERVER_ERROR');
					await setSessionCookie(ctx, { session, user });
					return ctx.json({ ok: true });
				}
			)
		}
	}) satisfies BetterAuthPlugin;
