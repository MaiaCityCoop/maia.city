// I-457: how long the last delivery took, from Live's own records, and whether the next one may be
// offered for signature. Machine time only: submitted to on next, plus signed to live. The person's
// time in between is not counted. Nothing here touches an installation that was already signed.
import { OpError, type OpContext } from './registry';
import { changedPaths, type Shown } from './release-review';

/** The hard limit, in seconds. Samuel, 2026-12-14: 8 minutes now, 3 once installing is rebuilt. */
export const DELIVERY_LIMIT_S = 480;

/** The delivery itself: what runs, measures, installs and starts it. Tests and tools beside it are not. */
const DELIVERY =
	/^(\.github\/(workflows|actions)\/|delivery\/[\w-]+\.ts$|scripts\/(gate-[\w-]+|pool|ci-lanes)\.ts$|api\/(jobs\.ts$|outbox\/|ops\/(advance|delivery-time|snapshot[\w-]*)\.ts$))/;

type Delivery = { snapshot: string; seconds: number | null; limit: number };
/**
 * The newest release that reached live, with its slowest change: a change counts from its
 * submission until the first snapshot that carried it stood proven on next. One that failed alone
 * counts from that failure, for what follows is a person's retry. A time Live does not have makes
 * the whole unknown. A release is held to the limit it was signed under: the round that brings the
 * limit was signed before it and locks nothing out.
 */
export async function lastDelivery(ctx: OpContext): Promise<Delivery | null> {
	const [last] = await ctx.db.query<Delivery>(
		`SELECT r.snapshot::text, (r.signed_payload->>'limit_s')::int AS "limit",
 CASE WHEN bool_and(m.to_next IS NOT NULL)
  THEN ceil(max(m.to_next)+extract(epoch FROM r.observed_at-r.signed_at))::int END AS seconds
 FROM delivery.release r CROSS JOIN LATERAL (
  SELECT CASE WHEN d.admitted_at IS NOT NULL THEN extract(epoch FROM proof.at-greatest(d.admitted_at,
    (SELECT max(f.finished_at) FROM delivery.snapshot f
      WHERE f.state='red' AND f.members=ARRAY[c.id] AND f.finished_at<proof.at))) END AS to_next
  FROM jsonb_to_recordset(r.members) AS c(id bigint,snapshot bigint)
  LEFT JOIN delivery.change d ON d.id=c.id
  CROSS JOIN LATERAL (SELECT min(e.recorded_at) AS at FROM delivery.stage_evidence e
    WHERE e.snapshot BETWEEN c.snapshot AND r.snapshot) proof) m
 WHERE r.observed IS NOT NULL GROUP BY r.snapshot,r.signed_payload,r.observed_at,r.signed_at
 ORDER BY r.snapshot DESC LIMIT 1`
	);
	return last?.limit ? last : null;
}

/**
 * Refuses to offer a release while the last delivery was too slow or its time is unknown. Only a
 * release whose every change works on the delivery itself may pass; it answers why, for the card.
 */
export async function assertFastDelivery(ctx: OpContext, intents: Shown[]) {
	const last = await lastDelivery(ctx);
	if (!last || (last.seconds !== null && last.seconds <= last.limit)) return null;
	const paths = await Promise.all(intents.map((i) => changedPaths(ctx, i)));
	if (paths.length && paths.every((p) => p?.some((path) => DELIVERY.test(path))))
		return { seconds: last.seconds, limit: last.limit };
	throw new OpError(400, `delivery_too_slow:${last.seconds ?? 'unknown'}:${last.limit}`);
}
