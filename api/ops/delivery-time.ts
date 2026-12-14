// I-457: how long the last delivery took, from Live's own records, and whether the next one may be
// offered for signature. Machine time only: submitted to on next, plus signed to live. The person's
// time in between is not counted. Nothing here touches an installation that was already signed.
import { OpError, type OpContext } from './registry';
import { changedPaths, type Shown } from './release-review';

/**
 * The hard limit, in seconds. Samuel, 2026-12-14: everything counts, Neon's switch to the new
 * version included. 9 minutes until the front door (I-461) takes Neon's switch out of the time,
 * which alone took up to 2 of them; then 5.
 */
export const DELIVERY_LIMIT_S = 540;

/** The delivery itself: what runs, measures, installs and starts it. Tests and tools beside it are not. */
const DELIVERY =
	/^(\.github\/(workflows|actions)\/|delivery\/([\w-]+\.ts|cli\/(package\.json|bun\.lock))$|scripts\/(gate-[\w-]+|pool|ci-lanes)\.ts$|api\/(jobs\.ts$|outbox\/|ops\/(advance|delivery-time|snapshot[\w-]*)\.ts$))/;

type Delivery = { snapshot: string; seconds: number | null; limit: number };
/**
 * The newest release that reached live, with its slowest change: a change counts from its
 * submission until the first snapshot that carried it stood proven on next. A retry is a new
 * submission. A time Live does not have makes
 * the whole unknown. A release is held to the limit it was signed under: the round that brings the
 * limit was signed before it and locks nothing out. A limit raised since then counts at once, or a
 * release that is within today's limit would still hold the next one back (I-459).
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
	return last?.limit ? { ...last, limit: Math.max(last.limit, DELIVERY_LIMIT_S) } : null;
}

/**
 * Refuses to offer a release while the last delivery was too slow or its time is unknown. A release
 * that works on the delivery itself is the way out. It carries whatever was verified before it, so
 * the others it brings along are named for the card and not hidden behind it.
 */
export async function assertFastDelivery(ctx: OpContext, intents: Shown[]) {
	const last = await lastDelivery(ctx);
	if (!last || (last.seconds !== null && last.seconds <= last.limit)) return null;
	const paths = await Promise.all(intents.map((i) => changedPaths(ctx, i)));
	const works = paths.map((p) => !!p?.some((path) => DELIVERY.test(path)));
	if (!works.includes(true))
		throw new OpError(400, `delivery_too_slow:${last.seconds ?? 'unknown'}:${last.limit}`);
	const riders = intents.filter((_, n) => !works[n]).map((i) => i.id);
	return { seconds: last.seconds, limit: last.limit, riders };
}
