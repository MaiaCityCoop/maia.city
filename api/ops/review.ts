// I-462: the independent review of one READY commit, recorded on live. It is the approval: bound to
// the exact head, the pull request and the reviewing session (api/ops/admission.ts). Whoever built
// the intent, or ever held it, cannot give it.
import * as z from 'zod';
import { isAgent } from '../access';
import { reviewerState, reviewText, WAITING } from '../shared';
import { requireLiveDelivery } from './delivery';
import { holderOf, intentId, intentKey, lockIntent } from './intent-edit';
import { defineOp, OpError, type OpContext } from './registry';
import { standingOf, type Standing } from './reviews';
import { drive } from './self-drive';
import { nextReview } from './review-next';
import { appendTrace } from './trace';
import { transaction } from './tx';
import { needSession } from './worker-sessions';

/** Sessions live knows as builders of intent $1: they held it, said READY, or had a task of it. */
const BUILT = `SELECT 1 FROM ref r JOIN trace t ON t.id = r.from_id
 WHERE r.to_id = $1::uuid AND r.rel = 'about' AND (t.data->>'fact' = 'ready' AND $2 IN (t.data->>'by', t.session)
  OR (CASE WHEN t.session IS NULL THEN $2 LIKE 'user:%' AND t.actor = $3 ELSE t.session = $2 END)
   AND t.title LIKE 'Claimed by %')
 UNION ALL SELECT 1 FROM claim WHERE intent_id = $1::uuid AND holder = $2
 UNION ALL SELECT 1 FROM forge_outbox o WHERE o.kind IN ('start', 'tell') AND o.body->>'intent' = $1::uuid::text
  AND (o.body->>'session' = $2 OR coalesce(o.body->'sessions', '[]') ? $2 OR o.id::text = $4)`;

/** A builder that live started could come back under a fresh name. Only a known session is let in. */
const UNKNOWN = `SELECT 1 FROM forge_outbox o WHERE o.kind = 'start' AND o.body->>'intent' = $1::uuid::text
 AND o.parked_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM trace t WHERE t.session = $2 AND t.at < o.parked_at)`;

/** The reviewer live started has the review. Anyone else only when there is none, or it is lost. */
async function assertReviewer(t: OpContext, r: Standing, task: string | undefined) {
	const me = holderOf(t);
	const [built] = await t.db.query(BUILT, [r.intent_id, me, t.user.name, task ?? '']);
	if (built) throw new OpError(403, 'own_work: whoever built or held this intent cannot review it');
	const [given] = await t.db.query<{ id: string; session: string | null }>(
		"SELECT id, body->>'session' AS session FROM forge_outbox WHERE key = 'review:' || $1",
		[r.ready]
	);
	const mine = !!given && (given.session ? given.session === me : given.id === task);
	if (mine) return given.id;
	if (task) throw new OpError(403, 'task_over: this review was given to someone else. Stop here');
	const state = reviewerState(r.reviewer);
	if (state === 'started' || state === 'asking')
		throw new OpError(
			403,
			'in_review: a reviewer that live started has it. Another session may take over once that one is silent for an hour'
		);
	if (!isAgent(t.user)) return null;
	const [unknown] = await t.db.query(UNKNOWN, [r.intent_id, me]);
	if (unknown)
		throw new OpError(
			403,
			'maybe_builder: a cloud worker built this and live never heard from this session before it. A session live knows, or a person, may review it'
		);
	return null;
}

const LATE = 'reviewed: this commit has its review';

/** The newest READY, still without a verdict and still the head of the open pull request. */
async function reviewable(ctx: OpContext, id: string, head: string) {
	const r = await standingOf(ctx, id);
	if (!r) throw new OpError(400, 'no_ready: nobody said READY for this intent');
	if (r.head !== head)
		throw new OpError(400, `moved: READY now names ${r.head}. Review that commit, not ${head}`);
	if (r.verdict || r.revision_head === head) throw new OpError(400, LATE);
	return r;
}

async function stillOpen(ctx: OpContext, r: Standing) {
	const forge = ctx.ports.forge;
	if (!forge) throw new OpError(400, 'no_forge');
	const facts = (await forge.pulls([r.pr_number], true))[r.pr_number];
	if (facts?.open?.head !== r.head || facts.open.branch !== r.branch)
		throw new OpError(
			400,
			'moved: the pull request is not open at this commit any more. Its builder says READY again'
		);
}

export const reviewOps = [
	defineOp({
		name: 'intent.review',
		kind: 'mutation',
		description:
			"Record the one verdict on a READY commit you did not build: ready, or findings with what to repair. summary says what you tried and what happened, or the findings with file and line. Read intent.get first: its review holds the exact head, the builder's answers and what earlier rounds said. task is the id your start text names. proposes adds a question the shared list should have asked, as a proposal a person sees. Live binds the verdict to this head and to your session. ready makes live submit it at once, findings go back to the builder. The answer may carry next: another small review to do in this session.",
		input: z.object({
			intent: intentKey,
			head: z.string().regex(/^[0-9a-f]{40}$/),
			verdict: z.enum(['ready', 'findings']),
			summary: z.string().trim().min(40).max(8000),
			proposes: z.string().trim().min(10).max(200).optional(),
			task: z.uuid().optional()
		}),
		run: async (ctx, i) => {
			requireLiveDelivery();
			if (isAgent(ctx.user)) needSession(ctx);
			const id = await intentId(ctx, i.intent);
			// GitHub is asked before the lock. What it said is checked again when live submits.
			await stillOpen(ctx, await reviewable(ctx, id, i.head));
			const task = await transaction(ctx, async (t) => {
				await lockIntent(t, id);
				const r = await reviewable(t, id, i.head);
				const given = await assertReviewer(t, r, i.task);
				await t.db.query(
					`UPDATE forge_outbox SET sent_at = coalesce(sent_at, now()),
					  error = CASE WHEN error = '${WAITING}' THEN 'withdrawn: reviewed' ELSE error END,
					  body = CASE WHEN $2::uuid IS NULL THEN body ELSE body || jsonb_build_object('session', $3::text) END
					 WHERE key = 'review:' || $1`,
					[r.ready, given, holderOf(t)]
				);
				const ready = i.verdict === 'ready';
				await appendTrace(t, {
					about: [id],
					kind: 'tested',
					title: `Review ${r.round}: ${ready ? 'ready' : 'changes asked'} at ${i.head.slice(0, 8)}`,
					summary: i.summary,
					outcome: ready ? 'ok' : 'fail',
					correlation: given ?? undefined,
					data: {
						fact: 'review',
						of: r.ready,
						head: i.head,
						pr: r.pr_number,
						verdict: i.verdict,
						round: r.round,
						...(t.user.session ? {} : { by: holderOf(t) }),
						started: !!given
					}
				});
				if (i.proposes)
					await appendTrace(t, {
						about: [id],
						kind: 'learned',
						title: `Proposed for the shared questions: ${i.proposes}`,
						description: 'A person or an intent puts it into cloud/worker.md. Nothing changed yet.',
						outcome: 'open',
						subject: 'review:questions'
					});
				return given;
			});
			await drive(ctx, id);
			const r = (await standingOf(ctx, id))!;
			return {
				id: r.verdict!.id,
				says: reviewText(r, r),
				next: task ? await nextReview(ctx) : null
			};
		}
	})
];
