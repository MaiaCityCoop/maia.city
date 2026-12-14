// I-457: how long the last delivery took, from Live's own records, and whether the next one may be
// offered for signature. Machine time only: submitted to on next, plus signed to live. The person's
// time in between is not counted. Nothing here touches an installation that was already signed.
import { OpError, type OpContext } from './registry';
import { changedPaths, type Shown } from './release-review';

/** The hard limit, in seconds. */
export const DELIVERY_LIMIT_S = 180;

/** What makes a delivery fast or slow. A release that changes it is the way out of a slow one. */
const DELIVERY =
	/^(\.github\/|delivery\/|scripts\/|api\/(jobs\.ts$|outbox\/|ops\/(advance|snapshot)))/;

/**
 * The newest release that reached live, with its slowest change: a change counts from its
 * submission until the first snapshot that carried it stood proven on next. A time Live does not
 * have makes the whole unknown. Only a release signed under the limit is held to it: the round that
 * brings the limit was installed by the Live before it, and locks nothing out.
 */
export async function lastDelivery(ctx: OpContext) {
	const [last] = await ctx.db.query<{ snapshot: string; seconds: number | null; held: boolean }>(
		`SELECT r.snapshot::text, r.signed_payload ? 'limit_s' AS held, CASE WHEN bool_and(m.to_next IS NOT NULL)
  THEN ceil(max(m.to_next)+extract(epoch FROM r.observed_at-r.signed_at))::int END AS seconds
 FROM delivery.release r CROSS JOIN LATERAL (
  SELECT extract(epoch FROM (SELECT min(e.recorded_at) FROM delivery.stage_evidence e
    WHERE e.snapshot BETWEEN c.snapshot AND r.snapshot)-d.admitted_at) AS to_next
  FROM jsonb_to_recordset(r.members) AS c(id bigint,snapshot bigint)
  LEFT JOIN delivery.change d ON d.id=c.id) m
 WHERE r.observed IS NOT NULL GROUP BY r.snapshot,r.signed_payload,r.observed_at,r.signed_at
 ORDER BY r.snapshot DESC LIMIT 1`
	);
	return last?.held ? { snapshot: last.snapshot, seconds: last.seconds } : null;
}

/** Refuses to offer a release while the last delivery was too slow or its time is unknown. */
export async function assertFastDelivery(ctx: OpContext, intents: Shown[]) {
	const last = await lastDelivery(ctx);
	if (!last || (last.seconds !== null && last.seconds <= DELIVERY_LIMIT_S)) return;
	const paths = await Promise.all(intents.map((i) => changedPaths(ctx, i)));
	if (paths.some((p) => p?.some((path) => DELIVERY.test(path)))) return;
	throw new OpError(400, `delivery_too_slow:${last.seconds ?? 'unknown'}`);
}
