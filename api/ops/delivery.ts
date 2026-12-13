import { STATE_IN, IN_FLIGHT, LANDING, IS_HOLDABLE } from '../intent-lifecycle';
import { config, isPglite } from '../config';
import { OpError, type OpContext } from './registry';

export type Revision = {
	phase: string | null;
	revision_state: string | null;
	revision_head: string | null;
	verified_snapshot: string | null;
	head_sha: string | null;
};

// Only Live can attest a release after cutover. Retain the old state for reconciliation.
export const DISPLAY_PHASE = `coalesce(d.phase, CASE WHEN ${STATE_IN('i.state', LANDING)}
 AND EXISTS(SELECT FROM delivery.stream) THEN 'needs reconciliation' END)`;
export const DELIVERY_FROM = 'FROM intent i LEFT JOIN delivery.board d ON d.intent=i.id';
export const UNOBSERVED = "d.phase IS DISTINCT FROM 'live'";
export const OPEN_WORK = `${IS_HOLDABLE('i.state')} AND ${UNOBSERVED}`;
export const OPEN_PRS = `${DELIVERY_FROM} JOIN pr_facts f ON f.pr_number=i.pr_number WHERE ${OPEN_WORK}`;
export const DELEGATE = `CASE WHEN ${OPEN_WORK} THEN i.delegate_to END AS delegate_to`;

// Keep the admitted revision visible even if the linked PR changes head or closes.
export const REVISION_FIELDS = `${DISPLAY_PHASE} AS phase, d.state AS revision_state, d.head AS revision_head,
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
