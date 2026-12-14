// I-457: how long the last delivery took, from Live's own records, and whether that was over its
// limit. Machine time only: submitted to on next, plus signed to live. The person's time in between
// is not counted. It warns and stops nothing (Samuel, 2026-12-14): holding finished work back makes
// no delivery faster.
import type { OpContext } from './registry';

/**
 * The hard limit, in seconds. Samuel, 2026-12-14: everything counts, Neon's switch to the new
 * version included. 9 minutes until the front door (I-461) takes Neon's switch out of the time,
 * which alone took up to 2 of them; then 5.
 */
export const DELIVERY_LIMIT_S = 540;

type Delivery = { snapshot: string; seconds: number | null; limit: number };
/**
 * The newest release that reached live, with its slowest change: a change counts from its
 * submission until the first snapshot that carried it stood proven on next. A retry is a new
 * submission. A time Live does not have makes
 * the whole unknown. A release is held to the limit it was signed under: the round that brings the
 * limit was signed before it and locks nothing out.
 */
export async function lastDelivery(ctx: OpContext): Promise<Delivery | null> {
	const [last] = await ctx.db.query<Delivery>(
		`SELECT r.snapshot::text, (r.signed_payload->>'limit_s')::int AS "limit",
 CASE WHEN bool_and(m.to_next IS NOT NULL)
  THEN ceil(max(m.to_next)+extract(epoch FROM r.observed_at-r.signed_at))::int END AS seconds
 FROM delivery.release r CROSS JOIN LATERAL (
  SELECT extract(epoch FROM proof.at-d.admitted_at) AS to_next
  FROM jsonb_to_recordset(r.members) AS c(id bigint,snapshot bigint)
  LEFT JOIN delivery.change d ON d.id=c.id
  CROSS JOIN LATERAL (SELECT min(e.recorded_at) AS at FROM delivery.stage_evidence e
    WHERE e.snapshot BETWEEN c.snapshot AND r.snapshot) proof) m
 WHERE r.observed IS NOT NULL GROUP BY r.snapshot,r.signed_payload,r.observed_at,r.signed_at
 ORDER BY r.snapshot DESC LIMIT 1`
	);
	return last?.limit ? last : null;
}

/** The last delivery when it missed its limit or has no measured time, for the card to say so. */
export async function slowDelivery(ctx: OpContext) {
	const last = await lastDelivery(ctx);
	return last && (last.seconds === null || last.seconds > last.limit) ? last : null;
}
