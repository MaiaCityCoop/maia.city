import { randomBytes } from 'node:crypto';
import * as z from 'zod';
import { inviteValid, levelOf } from '../onboarding';
import { CITIZEN_SQL, PAID_SQL } from './citizen';
import { defineOp, OpError, type OpContext } from './registry';
import { may, roleGroups } from '../access';
import { offsetOf, paged, PAGING } from './page';
import { getAdapters } from '../adapters';
import { config } from '../config';
import { tx } from './brain-store';
import { CHALLENGE_MS, passkeyOptions, verifyPasskey } from './passkey';

type Role = 'admin' | 'traveler';

/** The people who used this environment, with the role set here as `override`. */
const peopleHere = (override: string) =>
	`SELECT user_id AS id, name, email, live_role, ${override} AS override, last_seen FROM member`;

/**
 * I-165: the one place live (the account system) and the other environments differ here. On live
 * every account comes from live's "user" and account_role, so a person who never called this API is
 * listed too, and a role change is the account's live role. Elsewhere the people who used this
 * environment (member) are listed. I-465: a deployed one takes their roles from live and changes
 * none; a localhost run may override them in its own database. Emails are verified ones only.
 */
const SEAM = {
	accounts: {
		people: `SELECT u.id, u.name, CASE WHEN u."emailVerified" THEN lower(u.email) END AS email,
		                coalesce(r.role, 'traveler') AS live_role, NULL::text AS override, m.last_seen
		           FROM "user" u LEFT JOIN account_role r ON r.user_id = u.id
		           LEFT JOIN member m ON m.user_id = u.id`,
		role: `SELECT r.role AS role, r.role AS live_role FROM account_role r WHERE r.user_id = $1`,
		admins: `SELECT count(*)::int AS n FROM account_role WHERE role = 'admin' AND user_id <> $1`,
		inherit: false,
		/** I-305: a role change here is proved with the person's passkey (the account system). */
		proved: (...a: Parameters<typeof stepUp>) => stepUp(...a),
		async write(ctx: OpContext, id: string, role: Role | null) {
			await ctx.db.query('UPDATE account_role SET role = $2 WHERE user_id = $1', [id, role]);
			await ctx.db.query('UPDATE member SET live_role = $2, role = NULL WHERE user_id = $1', [
				id,
				role
			]);
		}
	},
	deployed: { people: peopleHere('NULL::text') },
	localhost: {
		people: peopleHere('role'),
		role: `SELECT coalesce(role, live_role) AS role, live_role FROM member WHERE user_id = $1`,
		admins: `SELECT count(*)::int AS n FROM member
		          WHERE coalesce(role, live_role) = 'admin' AND user_id <> $1`,
		inherit: true,
		/** No passkey of maia.city works on a localhost page. Agents are refused by the capability. */
		proved: null,
		async write(ctx: OpContext, id: string, role: Role | null) {
			await ctx.db.query('UPDATE member SET role = $2 WHERE user_id = $1', [id, role]);
		}
	}
};
function side(ctx: OpContext) {
	if (ctx.isAccountSystem) return 'accounts';
	return config.ownRoles ? 'localhost' : 'deployed';
}

/** Where a role is changed: live, or a localhost run. A deployed environment refuses (I-465). */
function rolesOf(ctx: OpContext) {
	const here = side(ctx);
	if (here === 'deployed') throw new OpError(403, 'roles_on_live: roles are set on maia.city');
	return SEAM[here];
}

/** A person's verified email, so they can be invited by their user id (onboarding.invite). */
export async function emailOf(ctx: OpContext, id: string): Promise<string | null> {
	const [row] = await ctx.db.query<{ email: string | null }>(
		`SELECT email FROM (${SEAM[side(ctx)].people}) p WHERE p.id = $1`,
		[id]
	);
	return row?.email ?? null;
}

type Row = {
	id: string;
	name: string;
	email: string | null;
	live_role: Role;
	override: Role | null;
	role: Role;
	last_seen: string | null;
	citizen: boolean;
	paid_incomplete: boolean;
	invite_expires_at: string | null;
	village: string | null;
};

/** I-165: every change made on the Members page, kept as who, what, to whom and when. */
export async function audit(
	ctx: OpContext,
	action: 'invite' | 'role',
	target: string,
	detail: Record<string, unknown>
) {
	await ctx.db.query(
		`INSERT INTO member_audit (actor_id, actor_name, action, target_id, detail)
		 VALUES ($1, $2, $3, $4, $5)`,
		[ctx.user.id, ctx.user.name, action, target, JSON.stringify(detail)]
	);
}

/**
 * I-177: whether the asker may invite this member now, said by the server so the page only shows
 * it: 'ready', 'no_email' (the invite needs their verified email), or null (a citizen, already
 * invited, in a village, or yourself without onboarding.invite.self).
 */
function inviteFor(
	ctx: OpContext,
	r: { id: string; email: string | null; citizen: boolean },
	stage: string
) {
	if (r.citizen || stage === 'invited' || stage === 'villager') return null;
	if (r.id === ctx.user.id && !may(ctx.user, 'onboarding.invite.self')) return null;
	return r.email ? 'ready' : 'no_email';
}

/**
 * I-236: whether this account is the last admin on the account system (live), by the same queries
 * members.set_role uses for last_admin. The account system refuses to delete it (api/auth.ts).
 */
export async function isLastAdmin(userId: string): Promise<boolean> {
	const { db } = getAdapters();
	const [me] = await db.query<{ role: Role | null }>(SEAM.accounts.role, [userId]);
	if (!roleGroups(me?.role).includes('admin')) return false;
	const [others] = await db.query<{ n: number }>(SEAM.accounts.admins, [userId]);
	return !others?.n;
}

const roleInput = { id: z.string().min(1), role: z.enum(['admin', 'traveler']).nullable() };

/** The challenge a browser's assertion answers (its clientDataJSON), or null. */
function challengeIn(response: Record<string, unknown>) {
	try {
		const data = (response.response as { clientDataJSON?: string })?.clientDataJSON ?? '';
		const c = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')).challenge;
		return typeof c === 'string' ? c : null;
	} catch {
		return null;
	}
}

/**
 * I-305: granting access is a person's act, proved now. On the account system (where passkeys
 * live) a role change spends one challenge from members.role_challenge, bound to who asks, whose
 * role and to what, with the asker's own passkey, user verified. Agents never reach this: the
 * capability grants access, so authorize refuses them first.
 */
async function stepUp(
	ctx: OpContext,
	id: string,
	role: Role | null,
	response: Record<string, unknown> | undefined
) {
	if (!response) throw new OpError(401, 'step_up_required: sign with your passkey');
	const challenge = challengeIn(response);
	const [c] = challenge
		? await ctx.db.query<{ n: number }>(
				`SELECT 1 AS n FROM role_step_up WHERE challenge = $1 AND user_id = $2 AND target_id = $3
				   AND role IS NOT DISTINCT FROM $4 AND expires_at > now()`,
				[challenge, ctx.user.id, id, role]
			)
		: [];
	if (!c || !challenge) throw new OpError(400, 'no_challenge: ask for a new one');
	// Granting access is signed from live's own page only, as a release is (I-304).
	const v = await verifyPasskey(ctx, challenge, response, { expectedOrigin: config.signOrigins });
	// The challenge is spent once, with the passkey's counter.
	await tx(ctx, async (q) => {
		const spent = await q('DELETE FROM role_step_up WHERE challenge = $1 RETURNING challenge', [
			challenge
		]);
		if (!spent.length) throw new OpError(400, 'no_challenge: ask for a new one');
		await q('UPDATE passkey SET counter = $2 WHERE id = $1', [v.key.id, v.newCounter]);
	});
}

export const memberOps = [
	defineOp({
		name: 'members.list',
		kind: 'query',
		description:
			"Every account (on live, the account system: all of live's accounts; elsewhere the people who used this environment) with its live role and, on localhost, the override there, its onboarding stage (traveler, verified, invited with invite_expires_at, citizen, villager), whether it is a citizen, paid_incomplete: paying without having finished the onboarding, which is not citizenship (I-159, I-165), and invite: whether you may invite them now ('ready', 'no_email': they need a verified email first, or null) (I-177)." +
			PAGING(500),
		input: z.object(paged(500, 500)),
		run: async (ctx, i) => {
			const rows = await ctx.db.query<Row>(
				`WITH people AS (${SEAM[side(ctx)].people})
				 SELECT p.id, p.name, p.email, p.live_role, p.override,
				        coalesce(p.override, p.live_role) AS role, p.last_seen,
				        coalesce(${CITIZEN_SQL('c')}, false) AS citizen,
				        coalesce(${PAID_SQL('c')} AND NOT c.onboarded, false) AS paid_incomplete,
				        i.expires_at AS invite_expires_at, v.village_id AS village
				   FROM people p
				   LEFT JOIN billing_citizen c ON c.user_id = p.id
				   LEFT JOIN LATERAL (
				     SELECT expires_at FROM onboarding_invite i
				      WHERE i.invitee_user_id = p.id
				         OR (p.email IS NOT NULL AND lower(i.invitee_email) = p.email)
				      ORDER BY expires_at DESC LIMIT 1) i ON true
				   LEFT JOIN village_member v ON v.user_id = p.id
				  ORDER BY p.last_seen DESC NULLS LAST, p.name, p.id LIMIT $1 OFFSET $2`,
				[i.limit, offsetOf(i.cursor)]
			);
			const now = new Date();
			return {
				env: ctx.env,
				isAccountSystem: ctx.isAccountSystem,
				roles_here: side(ctx) !== 'deployed',
				members: rows.map((r) => {
					const invite = r.invite_expires_at ? { expires_at: r.invite_expires_at } : null;
					const { stage } = levelOf(
						{ emailVerified: !!r.email, invite, citizen: r.citizen, village: r.village },
						now
					);
					return {
						...r,
						last_seen: r.last_seen,
						invite_expires_at: inviteValid(invite, now) ? r.invite_expires_at : null,
						stage,
						invite: inviteFor(ctx, r, stage)
					};
				})
			};
		}
	}),
	defineOp({
		name: 'members.set_role',
		kind: 'mutation',
		description:
			"On live: set an account's live role, which holds in every environment. Next, main and previews refuse (roles_on_live, I-465): they take roles from live. A localhost run may override it in its own database; null = inherit. Refused (last_admin) when it would leave no admin, whoever asks; every change is kept in member_audit (I-165). People only (I-305): on live it needs response, the person's passkey assertion over a members.role_challenge for this id and role.",
		input: z.object({ ...roleInput, response: z.record(z.string(), z.unknown()).optional() }),
		run: async (ctx, { id, role, response }) => {
			const here = rolesOf(ctx);
			if (id === ctx.user.id) throw new OpError(400, 'cannot_change_own_role');
			if (!here.inherit && !role) throw new OpError(400, 'live_role_required');
			const [now] = await ctx.db.query<{ role: Role | null; live_role: Role | null }>(here.role, [
				id
			]);
			const [others] = await ctx.db.query<{ n: number }>(here.admins, [id]);
			const after = role ?? now?.live_role ?? 'traveler';
			// The last admin is the last person in the admin group, whatever the role is called.
			const admin = (r?: Role | null) => roleGroups(r).includes('admin');
			if (admin(now?.role) && !admin(after) && !others?.n) throw new OpError(400, 'last_admin');
			await here.proved?.(ctx, id, role, response);
			await here.write(ctx, id, role);
			await audit(ctx, 'role', id, { from: now?.role ?? null, to: after, set: role });
			return { ok: true };
		}
	}),
	defineOp({
		name: 'members.role_challenge',
		kind: 'mutation',
		description:
			'I-305: a passkey challenge bound to one role change (this id, this role), for your own passkeys, good for five minutes and once; members.set_role takes the assertion as response. People only.',
		input: z.object(roleInput),
		run: async (ctx, { id, role }) => {
			rolesOf(ctx);
			if (id === ctx.user.id) throw new OpError(400, 'cannot_change_own_role');
			const challenge = randomBytes(32).toString('base64url');
			const options = await passkeyOptions(ctx, challenge);
			// One statement: lapsed challenges go as the new one is kept.
			await ctx.db.query(
				`WITH lapsed AS (DELETE FROM role_step_up WHERE expires_at <= now())
				 INSERT INTO role_step_up (challenge, user_id, target_id, role, expires_at)
				 VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5))`,
				[challenge, ctx.user.id, id, role, CHALLENGE_MS / 1000]
			);
			return options;
		}
	})
];
