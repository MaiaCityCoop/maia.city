// I-159: who is a citizen, in one place. A citizen has gone through the whole onboarding, a
// passkey account (level 1), a verified email (level 2) and an invite redeemed through
// billing.checkout while it held (level 3), and has a running subscription to the citizen product.
// Polar's state says only whether someone paid; this module alone writes billing_citizen and
// decides citizenship, for every webhook, the reconcile, the backfill and the checkout. Reads go
// through CITIZEN_SQL or citizenOf, the same rule in SQL and in code.
import { CITIZEN, isCitizen } from '../billing';
import type { CustomerState } from '../billing';
import { citizenshipOf } from '../billing';
import type { Q } from './tx';

/** Whether a billing_citizen row (named by alias) holds a running subscription: paid. */
export const PAID_SQL = (alias: string) => `${alias}.status IN ('active', 'trialing')`;

/** The rule as SQL, for a billing_citizen row named by alias: paid and onboarded. */
export const CITIZEN_SQL = (alias: string) => `(${PAID_SQL(alias)} AND ${alias}.onboarded)`;

/** The rule in code, for a billing_citizen row (or Polar's fresh status and the row's flag). */
export const citizenOf = (row: { status?: string | null; onboarded?: boolean } | null) =>
	!!row && isCitizen(row.status) && row.onboarded === true;

/** Whether a person finished levels 1 to 3: an account with a verified email and a redeemed invite. */
export async function onboarded(q: Q, user: string): Promise<boolean> {
	const [row] = await q<{ ok: boolean }>(
		`SELECT EXISTS (SELECT 1 FROM member m WHERE m.user_id = $1 AND m.email IS NOT NULL)
		    AND EXISTS (SELECT 1 FROM onboarding_invite i WHERE i.redeemed_by = $1) AS ok`,
		[user]
	);
	return !!row?.ok;
}

/** The citizen product's Polar id, as billing.sync recorded it; null before the first sync. */
const citizenProduct = async (q: Q) =>
	(
		await q<{ polar_id: string | null }>('SELECT polar_id FROM billing_product WHERE key = $1', [
			CITIZEN
		])
	)[0]?.polar_id ?? null;

/**
 * Writes one user's payment from Polar's customer state, and their citizenship by the rule.
 * A payment without the onboarding is kept (shown to admins), never as citizenship.
 */
export async function writeCitizen(q: Q, state: CustomerState, now = new Date()) {
	if (!state.external_id) return null;
	const c = citizenshipOf(state, (await citizenProduct(q)) ?? '', now);
	const done = await onboarded(q, state.external_id);
	await q(
		`INSERT INTO billing_citizen (user_id, polar_customer_id, subscription_id, product_key, status,
		   current_period_end, cancel_at_period_end, onboarded, updated_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
		 ON CONFLICT (user_id) DO UPDATE SET polar_customer_id = $2, subscription_id = $3,
		   product_key = $4, status = $5, current_period_end = $6, cancel_at_period_end = $7,
		   onboarded = $8, updated_at = now()`,
		[
			state.external_id,
			state.id,
			c.subscription_id,
			c.citizen ? CITIZEN : null,
			c.status,
			c.current_period_end,
			c.cancel_at_period_end,
			done
		]
	);
	return c.citizen && done;
}

/**
 * Level 3 reached: the person's valid invite is redeemed (by billing.checkout, which checked it),
 * and a payment we already hold for them becomes citizenship. Returns whether they are a citizen.
 */
export async function redeem(q: Q, user: string, invite: string) {
	await q(
		`UPDATE onboarding_invite SET redeemed_by = $1, redeemed_at = now()
		 WHERE id = $2 AND redeemed_by IS NULL`,
		[user, invite]
	);
	const [row] = await q<{ status: string; onboarded: boolean }>(
		`UPDATE billing_citizen SET onboarded = $2, updated_at = now() WHERE user_id = $1
		 RETURNING status, onboarded`,
		[user, await onboarded(q, user)]
	);
	return citizenOf(row ?? null);
}
