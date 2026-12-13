import { PENDING_WRITE } from './forge-outbox';
import { STATE_IN, HOLDABLE } from '../intent-lifecycle';
import { OpError, type OpContext } from './registry';

// The queue key belongs to a branch. Admission and PR writes for that branch
// serialize only for the local transaction, never while waiting for GitHub.
export async function reserveBranch(
	ctx: OpContext,
	id: string,
	branch: string,
	submitting = false
) {
	await ctx.db.query("SELECT pg_advisory_xact_lock(hashtextextended('pr:' || $1,0))", [branch]);
	const [other] = await ctx.db.query(
		`
 SELECT 1 FROM intent i LEFT JOIN delivery.board b ON b.intent=i.id
 WHERE i.branch=$1 AND i.id<>$2 AND b.phase IS DISTINCT FROM 'live'
 AND (b.state IN ('ready','checking','verified') OR (i.pr_number IS NOT NULL AND ${STATE_IN('i.state', HOLDABLE)})) LIMIT 1`,
		[branch, id]
	);
	if (other) throw new OpError(400, 'revision_pinned');
	if (submitting) await assertNoPendingPr(ctx, branch);
}

export async function assertNoPendingPr(ctx: OpContext, branch: string, intent?: string) {
	const [pending] = await ctx.db.query(
		`
 SELECT 1 FROM forge_outbox WHERE key='pr:'||$1 AND ${PENDING_WRITE}
 AND ($2::text IS NULL OR body->>'intent'=$2) LIMIT 1`,
		[branch, intent ?? null]
	);
	if (pending) throw new OpError(400, 'pr_pending');
}
