// One exact reviewed head becomes a revision live verifies. intent.submit and live's own step
// (I-462, api/ops/self-drive.ts) share every check here.
import { STATE_IS } from '../intent-lifecycle';
import {
	admissionDigest,
	assertPolicyCoverage,
	DEPENDENCIES,
	eligibleApproval,
	LIVE_REVIEW,
	type LiveReview
} from './admission';
import { editing, holderOf, lockApproval, lockIntents } from './intent-edit';
import { waitsOf } from './needs';
import { openTodos } from './open-work';
import { reserveBranch } from './pr-ownership';
import { OpError, type OpContext } from './registry';
import { appendTrace } from './trace';
import { transaction } from './tx';
import { isAgent } from '../access';
import type { PrFacts } from '../forge';
import { RULE_SCORES_BRANCH } from '../forge-pr';
import { LIVE } from '../principal';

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

/** What GitHub says of the pull request. Read without a lock: it is another system's answer. */
async function readPulls(
	ctx: OpContext,
	{ pr, target, branch, head }: { pr: number; target: number; branch: string; head: string }
) {
	const forge = ctx.ports.forge;
	if (!forge) throw new OpError(400, 'no_forge');
	const facts = await forge.pulls(target === pr ? [pr] : [pr, target], true);
	const closed = facts[pr]?.closed;
	if (target !== pr && (!closed || closed.branch !== branch || closed.head !== head))
		throw new OpError(403, 'unreviewed_head');
	return facts[target];
}

/** Live's own side of the approval. The caller holds the intent's row, as whoever writes it does. */
async function approvalNow(
	t: OpContext,
	id: string,
	facts: PrFacts | undefined,
	{ target, branch, head }: { target: number; branch: string; head: string }
) {
	const [{ live }] = await t.db.query<{ live: LiveReview | null }>(
		`SELECT ${LIVE_REVIEW('$1::uuid')} AS live`,
		[id]
	);
	const approval = eligibleApproval(facts, target, live);
	if (!approval || approval.head !== head || approval.branch !== branch || !approval.review)
		throw new OpError(403, 'unreviewed_head');
	return { approval, live };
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
		DEPENDENCIES,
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
		approval: Awaited<ReturnType<typeof approvalNow>>['approval'];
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
 * The commit of this intent the next one must contain: what live verifies or verified and no person
 * signed into a live release yet. It cannot be taken out of the base any more, only followed.
 */
export async function mustContain(ctx: OpContext, id: string): Promise<string | null> {
	const [row] = await ctx.db.query<{ head: string }>(
		`SELECT c.head FROM delivery.change c WHERE c.intent = $1 AND (c.state IN ('ready', 'checking', 'verified')
		  OR EXISTS (SELECT FROM delivery.snapshot j WHERE j.state = 'green' AND c.id = ANY(j.members)
		   AND c.id <> ALL(j.conflicts) AND j.id > coalesce((SELECT max(snapshot) FROM delivery.release WHERE observed IS NOT NULL), 0)))
		 ORDER BY c.id DESC LIMIT 1`,
		[id]
	);
	return row?.head ?? null;
}

/**
 * The earlier commit steps back for the one that contains it, as READY made sure (api/ops/ready.ts).
 * Since that READY nothing else of this intent can be submitted. Its members stay in their snapshot.
 */
async function makeWay(t: OpContext, id: string, state: string) {
	if (state === 'checking') throw new OpError(400, 'still_verifying');
	await t.db.query(
		"UPDATE delivery.change SET state = 'superseded' WHERE intent = $1 AND state = 'verified'",
		[id]
	);
}

/**
 * Whoever waits for this intent waits for its newest commit from now on, under the approval it has,
 * also one that is being checked right now or failed: it may be checked again. Only one whose
 * approval is exactly the recorded one moves along; its checks run on the result. A dependent is
 * admitted under this intent's lock, so none is missed. One that is verified keeps what it was
 * verified with.
 */
async function rebind(t: OpContext, id: string, revision: string) {
	const waiting = await t.db.query<{
		id: string;
		intent: string;
		review: string;
		original: string | null;
		branch: string;
		pr: number;
		head: string;
		deps: Awaited<ReturnType<typeof submissionDependencies>>;
	}>(
		`SELECT c.id::text AS id, c.intent, c.review, c.admitted_review_id AS original, i.branch, i.pr_number::int AS pr, c.head,
		  (SELECT json_agg(json_build_object('id', n.need_id, 'level', n.level, 'revision', p.id::text) ORDER BY n.need_id)
		   FROM intent_need n LEFT JOIN delivery.change p ON p.intent = n.need_id AND p.id = ANY(c.needs) WHERE n.intent_id = c.intent) AS deps
		 FROM delivery.change c JOIN intent i ON i.id = c.intent
		 WHERE c.state NOT IN ('verified', 'superseded') AND c.needs && (SELECT array_agg(o.id) FROM delivery.change o WHERE o.intent = $1 AND o.id <> $2)`,
		[id, revision]
	);
	const digestOf = (w: (typeof waiting)[number], deps: typeof w.deps) =>
		admissionDigest(w.intent, w.pr, { branch: w.branch, head: w.head, review: w.original! }, deps);
	const moved = waiting
		.filter((w) => w.original && digestOf(w, w.deps) === w.review)
		.map((w) => {
			const deps = w.deps.map((d) => (d.id === id ? { ...d, revision } : d));
			return { id: w.id, review: digestOf(w, deps), needs: deps.map((d) => d.revision) };
		});
	await t.db.query(
		`UPDATE delivery.change c SET review = m.review, needs = m.needs
		 FROM jsonb_to_recordset($1::jsonb) AS m(id bigint, review text, needs bigint[])
		 WHERE c.id = m.id AND c.state NOT IN ('verified', 'superseded')`,
		[JSON.stringify(moved)]
	);
}

/** The record that this READY, with its verdict, is the one that was submitted. */
async function submittedFor(t: OpContext, id: string, head: string, ready?: string) {
	if (!ready) return;
	await appendTrace(t, {
		about: [id],
		kind: 'decided',
		title: `Submitted${isAgent(t.user) ? '' : ` by ${t.user.name === LIVE.name ? 'live' : t.user.name}`}: ${head.slice(0, 8)}`,
		description: 'Reviewed and complete. Live verifies it now with whatever else is ready.',
		data: { fact: 'submitted', of: ready }
	});
}

const needsOf = async (t: OpContext, id: string) =>
	(
		await t.db.query<{ id: string }>(
			'SELECT need_id AS id FROM intent_need WHERE intent_id = $1 ORDER BY need_id',
			[id]
		)
	).map((n) => n.id);

/**
 * Submits one exact reviewed head. Both ways in make the same checks. GitHub is asked first, then
 * the intent is locked, and everything live itself decides by is read under that lock. The holder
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
	const at = { pr, target, branch, head: i.head };
	const facts = await readPulls(ctx, at);
	const admit = async (t: OpContext) => {
		// READY, a verdict, a withdrawal and a question take the same lock. What this one needs decides
		// as well, so its rows are locked with it: nobody follows a need while it is being counted on.
		const needs = await needsOf(t, id);
		await lockIntents(t, [id, ...needs]);
		if ((await needsOf(t, id)).join() !== needs.join()) throw new OpError(400, 'needs_changed');
		const { approval, live } = await approvalNow(t, id, facts, at);
		const deps = await submissionDependencies(t, id, pr, branch);
		const review = admissionDigest(id, target, approval, deps);
		const [previous] = await t.db.query<Admitted>(
			`SELECT head,review,state,pr_chain,coalesce(refreshed_review,review) as effective,admitted_review_id as original FROM delivery.change
 WHERE intent=$1 AND (head=$2 OR state IN ('ready','checking','verified'))
 ORDER BY (head=$2) DESC LIMIT 1 FOR UPDATE`,
			[id, i.head]
		);
		const follows = !!live && !!previous && previous.head !== i.head;
		if (follows) {
			await lockApproval(t, id);
			await makeWay(t, id, previous.state);
		}
		const again = token === null && !!previous && !follows && previous.effective !== review;
		if (again && previous.state !== 'verified') throw new OpError(400, 'still_verifying');
		const refresh = again ? previous.effective : i.refresh_review;
		assertFollows({ ...i, refresh_review: refresh }, follows ? undefined : previous, {
			id,
			pr,
			target,
			review,
			approval,
			deps
		});
		const [row] = await t.db.query<{ revision: string }>(
			`SELECT delivery.admit($1,$2,$3,$5::bigint[])::text AS revision FROM delivery.stream
WHERE $6::int IS NULL OR EXISTS(SELECT 1 FROM claim WHERE intent_id=$1 AND holder=$4 AND token=$6 AND expires_at>clock_timestamp())`,
			[
				id,
				i.head,
				(follows ? null : previous?.review) ?? review,
				holderOf(t),
				deps.map((d) => d.revision),
				token
			]
		);
		if (!row) throw new OpError(403, 'not_admitted');
		const first = !previous || follows;
		if (first)
			await t.db.query('UPDATE delivery.change SET admitted_review_id=$2 WHERE id=$1', [
				row.revision,
				approval.review
			]);
		if (refresh) await refreshApproval(t, row.revision, review, pr, target);
		if (i.retry_base) await retryOnBase(t, row.revision, i.retry_base);
		if (live) await rebind(t, id, row.revision);
		if (first || refresh) await submittedFor(t, id, i.head, live?.ready);
		return {
			...row,
			head: i.head,
			review,
			revision_state: i.retry_base || first ? 'ready' : previous!.state
		};
	};
	return token === null ? transaction(ctx, admit) : editing(ctx, id, admit);
}
