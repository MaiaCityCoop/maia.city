import { wake } from './advance';
import { prOpened, type PrLink } from './intent-state';
import { transaction } from './tx';
import { reserveBranch } from './pr-ownership';
import { RULE_SCORES_BRANCH, PrTargetMismatch } from '../forge-pr';
import { assertRevisionEditable, requireLiveDelivery } from './delivery';
import { appendTrace } from './trace';
import * as z from 'zod';
import { STATE_IS, STATE_IN, HOLDABLE } from '../intent-lifecycle';
import { admissionDigest, assertPolicyCoverage, dependencies, eligibleApproval } from './admission';
import { waitsOf } from './needs';
import { openTodos } from './open-work';
import { AVAILABLE, canSend, queue, flush } from './forge-outbox';
import type { GithubWrite } from '../outbox';
import type { PrWrite } from '../forge';
import { heldBranch } from './gate-from-branch';
import { intentKey, intentId, editing, holderOf } from './intent-edit';
import { defineOp, OpError, type OpContext } from './registry';
import { refuseWorker } from './worker-sessions';

const PROTECTED = new Set(['main', 'next', 'live', RULE_SCORES_BRANCH]);

/** Only a feature branch may get an intent PR. */
const featureBranch = (b: string) => /^[\w][\w./-]*$/.test(b) && !PROTECTED.has(b);

// A queued request belongs to one lease, even if its owner reclaims the same branch.
const REQUESTED = `id=$1 AND branch=$2 AND ${STATE_IN('state', HOLDABLE)}
 AND EXISTS (SELECT 1 FROM claim WHERE intent_id=$1 AND holder=$3 AND token=$4 AND expires_at>clock_timestamp() FOR SHARE)`;

async function currentPrRequest(
	ctx: OpContext,
	id: string,
	branch: string,
	holder: string,
	token: number
) {
	if (!featureBranch(branch) || !Number.isSafeInteger(token) || token <= 0) return false;
	const [current] = await ctx.db.query<{ pr_number: number | null }>(
		`SELECT pr_number FROM intent WHERE ${REQUESTED}`,
		[id, branch, holder, token]
	);
	return current;
}

export async function linkRequestedPr(
	ctx: OpContext,
	id: string,
	branch: string,
	number: number,
	holder: string,
	token: number,
	draft?: boolean
) {
	if (!Number.isSafeInteger(number) || number <= 0) throw Error('Invalid PR receipt');
	return transaction(ctx, async (t) => {
		const [linked] = await t.db.query<PrLink>(
			`UPDATE intent SET pr_number=$5,updated_at=now() WHERE ${REQUESTED} AND (pr_number IS NULL OR pr_number=$5) RETURNING state,delegate_to`,
			[id, branch, holder, token, number]
		);
		if (linked && draft === false) await prOpened(t, id, number, linked);
		return !!linked;
	});
}

/** Commit the reservation before opening a PR. A lost acknowledgement must survive a process restart. */
export async function deliverRequestedPr(
	ctx: OpContext,
	id: string,
	write: Extract<GithubWrite, { kind: 'pr' }>,
	open: (w: PrWrite) => Promise<number>
) {
	const { intent, holder, token, ...w } = write;
	const [reserved] = await ctx.db.query(
		`UPDATE forge_outbox SET error='unconfirmed', parked_at=clock_timestamp()
 WHERE id=$1 AND body=$2::jsonb AND sent_at IS NULL AND ${AVAILABLE} RETURNING id`,
		[id, JSON.stringify(write)]
	);
	if (!reserved) throw Error('PR request superseded or reserved');
	const mark = async (reason: string | null) => {
		const [row] = await ctx.db.query(
			`UPDATE forge_outbox SET error=$2, parked_at=CASE WHEN $2::text IS NULL THEN NULL ELSE parked_at END
 WHERE id=$1 AND sent_at IS NULL AND error='unconfirmed' RETURNING id`,
			[id, reason]
		);
		if (!row) throw Error('PR reservation changed');
	};
	const current =
		intent &&
		holder &&
		token &&
		!w.files &&
		(await currentPrRequest(ctx, intent, w.branch, holder, token));
	if (!current || !intent || !holder || !token) {
		await mark('stale_before_send');
		throw Error('Stale PR request before send');
	}
	let number: number;
	try {
		number = await open({ ...w, expectPr: current.pr_number });
	} catch (e) {
		// A definite refusal can follow normal outbox backoff. Transport failure is ambiguous.
		if (e instanceof PrTargetMismatch) await mark('stale_before_send');
		else if (e instanceof Error && /^github \S+: (401|403|404|410|422|429)\b/.test(e.message))
			await mark(null);
		throw e;
	}
	if (!Number.isSafeInteger(number) || number <= 0) throw Error('Invalid PR receipt');
	await mark(`unconfirmed: PR #${number}`);
	if (!(await linkRequestedPr(ctx, intent, w.branch, number, holder, token, w.draft)))
		throw Error('Lease or branch changed during PR open');
	return { number };
}

const revisionHash = z.string().regex(/^[0-9a-f]{40}$/);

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
	const approval = eligibleApproval(facts[target]);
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

export const intentPrOps = [
	defineOp({
		name: 'intent.submit',
		kind: 'mutation',
		description:
			'Manually admit the exact reviewed head of a claimed working intent to Live verification. Requires its own approved main PR. Repeating an identical submission returns its current revision_state. For a failed or conflicting head, retry_base explicitly requests fresh verification after a different base turns green. Before first signature, pass the previous review digest in refresh_review to bind a replacement approval on the identical verified revision. Only for a closed unmerged PR, include replacement_pr with the newly approved PR number for the same branch and commit.',
		input: z.strictObject({
			intent: intentKey,
			head: revisionHash,
			retry_base: revisionHash.optional(),
			replacement_pr: z.number().int().positive().max(2147483647).optional(),
			refresh_review: z
				.string()
				.regex(/^[0-9a-f]{64}$/)
				.optional()
		}),
		run: async (ctx, i) => {
			requireLiveDelivery();
			await refuseWorker(ctx, 'submits');
			const id = await intentId(ctx, i.intent);
			const { branch, pr, token } = await heldBranch(ctx, id);
			if (!featureBranch(branch)) throw new OpError(400, 'bad_branch');
			if (!pr) throw new OpError(400, 'not_ready');
			const target = i.replacement_pr ?? pr;
			if (i.replacement_pr && (target === pr || !i.refresh_review || i.retry_base))
				throw new OpError(400, 'refresh_unavailable');
			const approval = await reviewedHead(ctx, pr, target, branch, i.head);
			const submitted = await editing(ctx, id, async (t, id) => {
				const deps = await submissionDependencies(t, id, pr, branch);
				const review = admissionDigest(id, target, approval, deps);
				const [previous] = await t.db.query<Admitted>(
					`SELECT head,review,state,pr_chain,coalesce(refreshed_review,review) as effective,admitted_review_id as original FROM delivery.change
 WHERE intent=$1 AND (head=$2 OR state IN ('ready','checking','verified'))
 ORDER BY (head=$2) DESC LIMIT 1 FOR UPDATE`,
					[id, i.head]
				);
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
				if (previous) {
					if (previous.head !== i.head) throw new OpError(400, 'revision_pinned');
					if (
						(!i.refresh_review && previous.effective !== review) ||
						previous.state === 'superseded'
					)
						throw new OpError(400, 'new_head_required');
				}
				const [row] = await t.db.query<{ revision: string }>(
					`SELECT delivery.admit($1,$2,$3,$5::bigint[])::text AS revision FROM delivery.stream
WHERE EXISTS(SELECT 1 FROM claim WHERE intent_id=$1 AND holder=$4 AND token=$6 AND expires_at>clock_timestamp())`,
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
				return {
					...row,
					head: i.head,
					review,
					revision_state: i.retry_base ? 'ready' : (previous?.state ?? 'ready')
				};
			});
			await wake(ctx);
			return submitted;
		}
	}),
	defineOp({
		name: 'intent.pr',
		kind: 'mutation',
		description:
			"Open or update the claimed branch's PR into main through Live. The title must end in (I-123) for that intent. Live links the returned PR number to the requested intent. Submit its approved head with intent.submit. Returns sent, queued or none.",
		input: z.object({
			intent: intentKey,
			title: z.string().min(1).max(256),
			body: z.string().max(60_000).default(''),
			draft: z.boolean().default(false)
		}),
		run: async (ctx, i) => {
			await canSend(ctx, { kind: 'pr' });
			const { branch, row } = await editing(ctx, i.intent, async (ctx, id) => {
				const { branch, seq, token } = await heldBranch(ctx, id);
				if (!featureBranch(branch))
					throw new OpError(400, `bad_input: no intent PR may come from "${branch}"`);
				const holder = holderOf(ctx);
				if (!new RegExp(`\\(I-${seq}\\)\\s*$`).test(i.title))
					throw new OpError(400, `bad_input: the title must end with "(I-${seq})"`);
				await assertRevisionEditable(ctx, id);
				await reserveBranch(ctx, id, branch);
				const row = await queue(ctx, {
					kind: 'pr',
					holder,
					token,
					intent: id,
					branch,
					title: i.title,
					body: i.body,
					draft: i.draft
				});
				return { row, branch };
			});
			return { sent: await flush(ctx, row), branch };
		}
	})
];
