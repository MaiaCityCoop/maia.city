import { STATE_IN, STATE_IS, IN_FLIGHT, LANDING, IS_HOLDABLE } from '../intent-lifecycle';
import { config, isPglite } from '../config';
import { OpError, type OpContext } from './registry';

export type Revision = {
	phase: string | null;
	revision_state: string | null;
	revision_reason: string | null;
	revision_head: string | null;
	verified_snapshot: string | null;
	head_sha: string | null;
};

// A stored landing without Live evidence always needs reconciliation.
export const DISPLAY_PHASE = `coalesce(d.phase, CASE WHEN ${STATE_IN('i.state', LANDING)}
 THEN 'needs reconciliation' END)`;

/** I-462: the newest of two facts: live accepted READY, or its review approved it. */
const REVIEWING = `(SELECT CASE t.data->>'fact' WHEN 'ready' THEN 'ready' ELSE 'approved' END FROM ref r
 JOIN trace t ON t.id = r.from_id WHERE r.to_id = i.id AND r.rel = 'about' AND (t.data->>'fact' = 'ready'
 OR (t.data->>'fact' = 'review' AND t.data->>'verdict' = 'ready')) ORDER BY t.seq DESC LIMIT 1)`;
/** A branch, a pull request or work on its trace: what was begun is no idea any more. */
const WORKED = `(i.branch IS NOT NULL OR i.pr_number IS NOT NULL OR EXISTS (SELECT 1 FROM ref r JOIN trace t
 ON t.id = r.from_id WHERE r.to_id = i.id AND r.rel = 'about' AND t.kind IN ('tried', 'tested', 'measured')))`;
/** What decides the column of an open intent beside its state and phase (api/shared/intent-column.ts). */
export const COLUMN_FIELDS = `CASE WHEN ${IS_HOLDABLE('i.state')} THEN ${REVIEWING} END AS reviewing,
 CASE WHEN ${STATE_IS('i.state', 'idea')} THEN ${WORKED} END AS worked`;
/** Since when the delivery does what its phase says, for a submitted revision. */
export const PHASE_SINCE = `(SELECT CASE d.phase WHEN 'deploying' THEN min(x.signed_at) WHEN 'ready to sign' THEN min(e.recorded_at) END
 FROM delivery.release x LEFT JOIN delivery.stage_evidence e ON e.snapshot = x.snapshot WHERE x.snapshot >= d.verified_snapshot) AS released_at,
 (SELECT v.finished_at FROM delivery.snapshot v WHERE v.id = d.verified_snapshot) AS verified_at,
 (SELECT c.admitted_at FROM delivery.change c WHERE c.id = d.id) AS submitted_at`;
export const DELIVERY_FROM = 'FROM intent i LEFT JOIN delivery.board d ON d.intent=i.id';
export const UNOBSERVED = "d.phase IS DISTINCT FROM 'live'";
export const OPEN_WORK = `${IS_HOLDABLE('i.state')} AND ${UNOBSERVED}`;
export const OPEN_PRS = `${DELIVERY_FROM} JOIN pr_facts f ON f.pr_number=i.pr_number WHERE ${OPEN_WORK}`;
export const DELEGATE = `CASE WHEN ${OPEN_WORK} THEN i.delegate_to END AS delegate_to`;

// Keep the admitted revision visible even if the linked PR changes head or closes.
export const REVISION_FIELDS = `${DISPLAY_PHASE} AS phase, d.state AS revision_state, d.reason AS revision_reason, d.head AS revision_head,
 d.verified_snapshot::text AS verified_snapshot, f.head_sha`;
export const REVISION_FROM = `${DELIVERY_FROM}
 LEFT JOIN pr_facts f ON f.pr_number=i.pr_number`;

// Observation advances delivery.board without rewriting the intent or its decision history.
export const CAN_ASK = `${STATE_IN('i.state', IN_FLIGHT)} AND ${UNOBSERVED}`;
export const QUESTION = `CASE WHEN ${CAN_ASK} THEN i.needs_decision END`;

export function requireLiveDelivery() {
	if (!config.github.acceptSnapshots && !isPglite()) throw new OpError(403, 'not_live');
}

// An initialized stream owns coordination even when no batch is ready.
export async function snapshotsActive(ctx: OpContext, lock = false) {
	const [stream] = await ctx.db.query(
		'SELECT singleton FROM delivery.stream' + (lock ? ' FOR UPDATE' : '')
	);
	if (!stream) return false;
	requireLiveDelivery();
	return true;
}

// Serialize edits with intent.submit. Query again after acquiring the row lock
// so a concurrent commit is visible under READ COMMITTED.
type Link = { branch: string | null; pr_number: number | null };
export async function assertRevisionEditable(ctx: OpContext, id: string, patch?: Partial<Link>) {
	const [row] = await ctx.db.query<Link>(
		'SELECT branch, pr_number::int AS pr_number FROM intent WHERE id=$1 FOR UPDATE',
		[id]
	);
	if (
		patch &&
		row &&
		(patch.branch === undefined || patch.branch === row.branch) &&
		(patch.pr_number === undefined || patch.pr_number === row.pr_number)
	)
		return;
	const [pinned] = await ctx.db.query(
		"SELECT 1 FROM delivery.change WHERE intent=$1 AND state IN ('ready','checking','verified')",
		[id]
	);
	if (pinned) throw new OpError(400, 'revision_pinned');
	return row;
}
