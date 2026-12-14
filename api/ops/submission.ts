// One exact reviewed head becomes a revision live verifies. intent.submit and live's own step
// (I-462, api/ops/self-drive.ts) share every check here.
import { STATE_IS } from '../intent-lifecycle';
import {
	admissionDigest,
	assertPolicyCoverage,
	dependencies,
	eligibleApproval,
	LIVE_VERDICT,
	type Verdict
} from './admission';
import { editing, holderOf } from './intent-edit';
import { waitsOf } from './needs';
import { openTodos } from './open-work';
import { reserveBranch } from './pr-ownership';
import { OpError, type OpContext } from './registry';
import { appendTrace } from './trace';
import { transaction } from './tx';
import { RULE_SCORES_BRANCH } from '../forge-pr';

const PROTECTED = new Set(['main', 'next', 'live', RULE_SCORES_BRANCH]);

/** Only a feature branch may get an intent PR. */
export const featureBranch = (b: string) => /^[\w][\w./-]*$/.test(b) && !PROTECTED.has(b);

// A red base can implicate healthy heads. Only a new green base and a fresh
// submission can retry them. Keep the failed snapshots and remeasure singly.
async function retryOnBase(ctx: OpContext, revision: string, base: string) {
	const [row] = await ctx.db.query(
		`UPDATE delivery.change c SET state='ready', width=1, turn=default, admitted_at=clock_timestamp()
 FROM delivery.stream s
 WHERE c.id=$1 AND c.state IN ('failed','conflict') AND s.verified=$2
 AND EXISTS (SELECT FROM delivery.snapshot j WHERE j.state='green' AND j.candidate=s.verified
 AND j.policy=s.policy AND j.runner_sha=s.runner)
 AND s.verified<>(SELECT j.base FROM delivery.snapshot j WHERE c.id=ANY(j.members) ORDER BY j.id DESC LIMIT 1)
 RETURNING c.id`,
		[revision, base]
	);
	if (!row) throw new OpError(400, 'retry_unavailable');
}

async function reviewedHead(
	ctx: OpContext,
	id: string,
	pr: number,
	target: number,
	branch: string,
	head: string
) {
	// Read GitHub without holding a database lease lock. Recheck the PR and holder inside the edit.
	const forge = ctx.ports.forge;
	if (!forge) throw new OpError(400, 'no_forge');

	const facts = await forge.pulls(target === pr ? [pr] : [pr, target], true);
	const closed = facts[pr]?.closed;
	if (target !== pr && (!closed || closed.branch !== branch || closed.head !== head))
		throw new OpError(403, 'unreviewed_head');
	const [{ verdict }] = await ctx.db.query<{ verdict: Verdict | null }>(
		`SELECT ${LIVE_VERDICT('$1::uuid', '$2', '$3::int')} AS verdict`,
		[id, head, target]
	);
	const approval = eligibleApproval(facts[target], verdict);
	if (!approval || approval.head !== head || approval.branch !== branch || !approval.review)
		throw new OpError(403, 'unreviewed_head');
	return approval;
}

type Admitted = {
	head: string;
	review: string;
	state: string;
	effective: string;
	original: string | null;
	pr_chain: number[];
};

// assertPolicyCoverage holds the stream share lock against signatures and observations.
// Reconstruct the admission digest using the original GitHub review ID so a different
// PR, head, branch or dependency cannot be smuggled in with a replacement approval.
async function refreshApproval(
	ctx: OpContext,
	revision: string,
	review: string,
	pr: number,
	target: number
) {
	const [row] = await ctx.db.query<{ intent: string; head: string; review_epoch: string }>(
		`UPDATE delivery.change c SET refreshed_review=$2, review_epoch=c.review_epoch+1,
 pr_chain=case when $3::int=$4::int then c.pr_chain when cardinality(c.pr_chain)=0
 then array[$3,$4] else array_append(c.pr_chain,$4) end
 FROM delivery.board b WHERE c.id=$1 AND c.id=b.id AND b.state='verified'
 AND b.verified_snapshot IS NOT NULL AND NOT EXISTS (
   SELECT FROM delivery.release WHERE receipt IS NOT NULL AND snapshot>=b.verified_snapshot
 ) RETURNING c.intent, c.head, c.review_epoch`,
		[revision, review, pr, target]
	);
	if (!row) throw new OpError(400, 'refresh_unavailable');
	if (target === pr) return;
	const [linked] = await ctx.db.query(
		`UPDATE intent SET pr_number=$3,updated_at=now() WHERE id=$1 AND pr_number=$2
 AND NOT EXISTS (SELECT FROM intent WHERE pr_number=$3) RETURNING id`,
		[row.intent, pr, target]
	);
	if (!linked) throw new OpError(400, 'refresh_unavailable');
	await appendTrace(ctx, {
		about: [row.intent],
		kind: 'decided',
		title: 'Replaced closed PR #' + pr + ' with #' + target,
		summary: 'Verified head ' + row.head + ' retained. Review the replacement before signing.',
		data: { revision, pr, target, review, epoch: row.review_epoch }
	});
}

async function submissionDependencies(t: OpContext, id: string, pr: number, branch: string) {
	const [ready] = await t.db.query(
		`SELECT id FROM intent WHERE id=$1 AND branch=$2 AND pr_number=$3 AND ${STATE_IS('state', 'working')} AND needs_decision IS NULL FOR UPDATE`,
		[id, branch, pr]
	);
	if (!ready) throw new OpError(400, 'not_ready');
	await reserveBranch(t, id, branch, true);
	if ((await waitsOf(t, [id])).get(id)?.length || (await openTodos(t, id)).length)
		throw new OpError(400, 'open_work');
	await assertPolicyCoverage(t, id);
	const deps = await t.db.query<{ id: string; level: string; revision: string | null }>(
		dependencies('$1'),
		[id]
	);
	if (deps.some((d) => d.revision === null)) throw new OpError(403, 'not_admitted');
	return deps;
}

type Submission = {
	head: string;
	retry_base?: string;
	replacement_pr?: number;
	refresh_review?: string;
};
/** Whose submission it is: the claim's holder, by its token, or live itself (I-462). */
type Submitter = { branch: string; pr: number | null; token: number | null };

/** Whether this submission may follow what is already submitted of the intent. */
function assertFollows(
	i: Submission,
	previous: Admitted | undefined,
	at: {
		id: string;
		pr: number;
		target: number;
		review: string;
		approval: Awaited<ReturnType<typeof reviewedHead>>;
		deps: Awaited<ReturnType<typeof submissionDependencies>>;
	}
) {
	const { id, pr, target, review, approval, deps } = at;
	if (
		i.refresh_review &&
		(i.retry_base ||
			!previous?.original ||
			previous.state !== 'verified' ||
			previous.effective !== i.refresh_review ||
			(previous.pr_chain.length > 0 && previous.pr_chain.at(-1) !== pr) ||
			(target !== pr &&
				(previous.pr_chain.includes(target) || approval.review === previous.original)) ||
			review === previous.effective ||
			previous.review !==
				admissionDigest(
					id,
					previous.pr_chain[0] ?? pr,
					{ ...approval, review: previous.original },
					deps
				))
	)
		throw new OpError(400, 'refresh_unavailable');
	if (i.retry_base && !previous) throw new OpError(400, 'retry_unavailable');
	if (!previous) return;
	if (previous.head !== i.head) throw new OpError(400, 'revision_pinned');
	if ((!i.refresh_review && previous.effective !== review) || previous.state === 'superseded')
		throw new OpError(400, 'new_head_required');
}

/**
 * Submits one exact reviewed head. Both ways in make the same checks: the approval is read fresh, the
 * intent is locked, and its todos, question, needs and checks are read under that lock. The holder
 * acts under its claim. Live acts on READY and the recorded review, where no claim is needed: the
 * review names the head, and a branch that moved since is no longer that head.
 */
export async function submitReviewed(ctx: OpContext, id: string, i: Submission, by: Submitter) {
	const { branch, pr, token } = by;
	if (!featureBranch(branch)) throw new OpError(400, 'bad_branch');
	if (!pr) throw new OpError(400, 'not_ready');
	const target = i.replacement_pr ?? pr;
	if (i.replacement_pr && (target === pr || !i.refresh_review || i.retry_base))
		throw new OpError(400, 'refresh_unavailable');
	const approval = await reviewedHead(ctx, id, pr, target, branch, i.head);
	const admit = async (t: OpContext) => {
		const deps = await submissionDependencies(t, id, pr, branch);
		const review = admissionDigest(id, target, approval, deps);
		const [previous] = await t.db.query<Admitted>(
			`SELECT head,review,state,pr_chain,coalesce(refreshed_review,review) as effective,admitted_review_id as original FROM delivery.change
 WHERE intent=$1 AND (head=$2 OR state IN ('ready','checking','verified'))
 ORDER BY (head=$2) DESC LIMIT 1 FOR UPDATE`,
			[id, i.head]
		);
		assertFollows(i, previous, { id, pr, target, review, approval, deps });
		const [row] = await t.db.query<{ revision: string }>(
			`SELECT delivery.admit($1,$2,$3,$5::bigint[])::text AS revision FROM delivery.stream
WHERE $6::int IS NULL OR EXISTS(SELECT 1 FROM claim WHERE intent_id=$1 AND holder=$4 AND token=$6 AND expires_at>clock_timestamp())`,
			[id, i.head, previous?.review ?? review, holderOf(t), deps.map((d) => d.revision), token]
		);
		if (!row) throw new OpError(403, 'not_admitted');
		if (!previous)
			await t.db.query('UPDATE delivery.change SET admitted_review_id=$2 WHERE id=$1', [
				row.revision,
				approval.review
			]);
		if (i.refresh_review) await refreshApproval(t, row.revision, review, pr, target);
		if (i.retry_base) await retryOnBase(t, row.revision, i.retry_base);
		if (!previous && token === null)
			await appendTrace(t, {
				about: [id],
				kind: 'decided',
				title: `Submitted by live: ${i.head.slice(0, 8)}`,
				description: 'Reviewed and complete. Live verifies it now with whatever else is ready.'
			});
		return {
			...row,
			head: i.head,
			review,
			revision_state: i.retry_base ? 'ready' : (previous?.state ?? 'ready')
		};
	};
	return token === null ? transaction(ctx, admit) : editing(ctx, id, admit);
}
