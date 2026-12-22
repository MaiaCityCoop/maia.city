// The one duplicate rule's table (api/inbound.ts's once): each (provider, key) is claimed
// once and kept KEEP_DAYS; a key whose apply failed is forgotten so the provider's retry applies.
import type { OpContext } from './registry';

/** How long a key is remembered: far longer than the window and than any provider's retries. */
export const KEEP_DAYS = 30;

/** True when this key is new (and now claimed); keys older than KEEP_DAYS go in the same statement. */
export async function claimDelivery(ctx: OpContext, provider: string, id: string) {
	const [fresh] = await ctx.db.query(
		`WITH gone AS (DELETE FROM inbound_delivery WHERE received_at < now() - make_interval(days => $3))
		 INSERT INTO inbound_delivery (provider, id) VALUES ($1, $2)
		 ON CONFLICT (provider, id) DO NOTHING RETURNING id`,
		[provider, id, KEEP_DAYS]
	);
	return !!fresh;
}

/** Forgets a claimed key, after its apply failed. */
export async function forgetDelivery(ctx: OpContext, provider: string, id: string) {
	await ctx.db.query('DELETE FROM inbound_delivery WHERE provider = $1 AND id = $2', [
		provider,
		id
	]);
}
