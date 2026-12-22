// Onboarding: where a person stands (levelOf), invites and the village. A passkey makes a
// traveler (level 1); a verified email from live's token is level 2; level 3 is invite only, from
// a citizen or an admin, and is redeemed through billing.checkout within 24 h; a citizen joins a
// village (a mock with one village). Inviting is an op, so agents invite through MCP; the UI has
// buttons only.
import * as z from 'zod';
import { config } from '../config';
import { startMail } from '../mail';
import { inviteValid, levelOf } from '../onboarding';
import { CITIZEN_SQL } from './citizen';
import { audit, emailOf } from './members';
import { ensureMemberIdentity } from './identities';
import { defineOp, OpError, type OpContext, one } from './registry';
import { may } from '../access';

type Invite = { id: string; inviter_id: string; inviter: string | null; expires_at: string };

/** The caller's newest invite, valid or not: by their user id or their verified email. */
export async function latestInvite(ctx: OpContext): Promise<Invite | null> {
	const [row] = await ctx.db.query<Invite>(
		`SELECT i.id, i.inviter_id, m.name AS inviter, i.expires_at FROM onboarding_invite i
		 LEFT JOIN member m ON m.user_id = i.inviter_id
		 WHERE i.invitee_user_id = $1 OR ($2::text IS NOT NULL AND lower(i.invitee_email) = $2)
		 ORDER BY i.expires_at DESC LIMIT 1`,
		[ctx.user.id, ctx.user.email ?? null]
	);
	return row ?? null;
}

/** For billing.checkout: a verified email and an invite that still holds, or the reason why not. */
export async function requireRedeemable(
	ctx: OpContext
): Promise<{ email: string; invite: string }> {
	if (!ctx.user.email) throw new OpError(400, 'email_required');
	const invite = await latestInvite(ctx);
	if (!invite) throw new OpError(400, 'no_invite');
	if (!inviteValid(invite, new Date())) throw new OpError(400, 'invite_expired');
	return { email: ctx.user.email, invite: invite.id };
}

/** The one citizen rule (api/ops/citizen.ts). */
async function isCitizen(ctx: OpContext, userId: string) {
	const rows = await ctx.db.query(
		`SELECT 1 FROM billing_citizen c WHERE c.user_id = $1 AND ${CITIZEN_SQL('c')}`,
		[userId]
	);
	return rows.length > 0;
}

/**
 * Keeps the verified email the token carries, so the person can be invited by user id, and sends
 * this environment's level 2 mail the first time it sees it (once: level2_mailed_at).
 */
async function remember(ctx: OpContext) {
	if (!ctx.user.email) return;
	const [m] = await ctx.db.query<{ inserted: boolean }>(
		`INSERT INTO member (user_id, name, live_role, email) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (user_id) DO UPDATE SET email = excluded.email RETURNING (xmax = 0) AS inserted`,
		[ctx.user.id, ctx.user.name, ctx.user.liveRole, ctx.user.email]
	);
	if (m?.inserted) await ensureMemberIdentity(ctx.db, ctx.user);
	const first = await ctx.db.query(
		`UPDATE member SET level2_mailed_at = now()
		 WHERE user_id = $1 AND level2_mailed_at IS NULL RETURNING user_id`,
		[ctx.user.id]
	);
	if (first.length)
		await startMail(
			ctx,
			'level-2',
			ctx.user.email,
			{ name: ctx.user.name },
			{ userId: ctx.user.id }
		);
}

async function status(ctx: OpContext) {
	await remember(ctx);
	const [invite, citizen, villages, joined] = await Promise.all([
		latestInvite(ctx),
		isCitizen(ctx, ctx.user.id),
		ctx.db.query<{ id: string; name: string }>(`SELECT id, name FROM village ORDER BY name`),
		ctx.db.query<{ id: string; name: string }>(
			`SELECT v.id, v.name FROM village_member m JOIN village v ON v.id = m.village_id
			 WHERE m.user_id = $1`,
			[ctx.user.id]
		)
	]);
	const village = joined[0] ?? null;
	const state = levelOf(
		{ emailVerified: !!ctx.user.email, invite, citizen, village: village?.id ?? null },
		new Date()
	);
	return {
		...state,
		email: ctx.user.email ?? null,
		citizen,
		invite: invite && {
			by: invite.inviter ?? 'a citizen',
			expires_at: invite.expires_at,
			valid: inviteValid(invite, new Date())
		},
		village,
		villages
	};
}

export const onboardingOps = [
	defineOp({
		name: 'onboarding.status',
		kind: 'query',
		description:
			'Where you stand in Maia City: level 1 traveler (passkey), level 2 (verified email), level 3 invited (an invite younger than 24 h), citizen, villager; what comes next, your invite and the villages.',
		input: z.object({}),
		run: (ctx) => status(ctx)
	}),
	defineOp({
		name: 'onboarding.invite',
		kind: 'mutation',
		description:
			'Invite a person to level 3 (citizens and admins): by their user id or their email. They get a mail and have 24 hours to become a citizen through the checkout. Only an admin may invite themselves; anyone else gets not_yourself.',
		input: z
			.object({ user: z.string().min(1).max(200).optional(), email: z.email().max(320).optional() })
			.refine((i) => !!i.user !== !!i.email, 'give user or email'),
		run: async (ctx, i) => {
			if (
				!may(ctx.user, 'onboarding.invite.without_citizenship') &&
				!(await isCitizen(ctx, ctx.user.id))
			)
				throw new OpError(403, 'not_allowed');
			// Admins go through the same onboarding. An admin may invite themselves
			// (with one admin and no citizen, nobody else could); then the same checkout as anyone.
			const own = ctx.user.email?.toLowerCase();
			const self = i.user === ctx.user.id || (!!own && i.email?.toLowerCase() === own);
			if (self && !may(ctx.user, 'onboarding.invite.self')) throw new OpError(400, 'not_yourself');
			let to = i.email?.toLowerCase() ?? null;
			if (i.user) {
				// On live an account may never have called this API; its verified email is live's.
				const email = await emailOf(ctx, i.user);
				if (!email) throw new OpError(400, 'no_email');
				to = email;
			}
			const [row] = await ctx.db.query<{ id: string; expires_at: string }>(
				`INSERT INTO onboarding_invite (inviter_id, invitee_user_id, invitee_email)
				 VALUES ($1, $2, $3) RETURNING id, expires_at`,
				[ctx.user.id, i.user ?? null, to]
			);
			const expiresAt = row.expires_at;
			await startMail(
				ctx,
				'invite',
				to!,
				{
					inviter: ctx.user.name,
					expiresAt: `${expiresAt.slice(0, 16).replace('T', ' ')} UTC`,
					url: `${config.siteOrigin}/?v=journey`
				},
				{ userId: i.user ?? null }
			);
			await audit(ctx, 'invite', i.user ?? to!, { email: to, expires_at: expiresAt });
			return { id: row.id, expires_at: expiresAt };
		}
	}),
	defineOp({
		name: 'village.join',
		kind: 'mutation',
		description: 'Join a village (citizens only; one mock village for now).',
		input: z.object({ village: z.string().min(1).max(100) }),
		run: async (ctx, i) => {
			if (!(await isCitizen(ctx, ctx.user.id))) throw new OpError(403, 'not_citizen');
			const v = await one(ctx.db.query(`SELECT id FROM village WHERE id = $1`, [i.village]));
			await ctx.db.query(
				`INSERT INTO village_member (user_id, village_id) VALUES ($1, $2)
				 ON CONFLICT (user_id) DO UPDATE SET village_id = excluded.village_id`,
				[ctx.user.id, i.village]
			);
			return status(ctx);
		}
	})
];
