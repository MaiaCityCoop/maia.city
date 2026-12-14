// I-462: the independent review of one READY commit, recorded on live. It is the approval: bound to
// the exact head, the pull request and the reviewing session (api/ops/admission.ts). Two can give it:
// the one session live itself started for exactly this READY, and a person. Sessions name
// themselves, so nothing a session says about itself counts. What counts is the task only the
// started reviewer was told.
import * as z from 'zod';
import { isAgent } from '../access';
import { ASKING, nextStep, WAITING } from '../shared';
import { requireLiveDelivery } from './delivery';
import { keepPr } from './github-events';
import { holderOf, intentId, intentKey, lockApproval } from './intent-edit';
import { defineOp, OpError, type OpContext } from './registry';
import { standingOf, type Standing } from './reviews';
import { drive } from './self-drive';
import { appendTrace } from './trace';
import { transaction } from './tx';
import { needSession } from './worker-sessions';

/** Whoever held intent $1, said READY for it or had a task to build it: $2 the holder, $3 the name. */
const BUILT = `SELECT 1 FROM ref r JOIN trace t ON t.id = r.from_id
 WHERE r.to_id = $1::uuid AND r.rel = 'about' AND (t.data->>'fact' = 'ready' AND $2 IN (t.data->>'by', t.session)
  OR (CASE WHEN t.session IS NULL THEN $2 LIKE 'user:%' AND t.actor = $3 ELSE t.session = $2 END)
   AND t.title LIKE 'Claimed by %')
 UNION ALL SELECT 1 FROM claim WHERE intent_id = $1::uuid AND holder = $2`;

/**
 * Lets in a person, and the reviewer live started: the first session that shows the task id has the
 * task for good. The id is written in its start text and nowhere else (api/ops/starts.ts).
 */
async function assertReviewer(t: OpContext, r: Standing, task: string | undefined) {
	const me = holderOf(t);
	if (isAgent(t.user)) {
		const [mine] = await t.db.query(
			`UPDATE forge_outbox SET body = body || jsonb_build_object('session', $3::text),
			  error = NULL, sent_at = coalesce(sent_at, now())
			 WHERE id = $1 AND kind = 'review' AND body->>'of' = $2 AND parked_at IS NOT NULL
			  AND coalesce(error, '') NOT LIKE 'withdrawn%' AND coalesce(error, '') NOT LIKE 'refused%'
			  AND NOT (coalesce(error, '') = '${ASKING}' AND parked_at > now() - interval '2 minutes')
			  AND coalesce(body->>'session', $3) = $3
			  AND NOT EXISTS (SELECT 1 FROM forge_outbox n WHERE n.kind = 'review' AND n.body->>'of' = $2 AND n.seq > forge_outbox.seq)
			 RETURNING id`,
			[task ?? null, r.ready, me]
		);
		if (!mine)
			throw new OpError(
				403,
				'not_reviewer: only the reviewer live started for this READY, or a person, may review it. Stop here'
			);
	}
	const [built] = await t.db.query(BUILT, [r.intent_id, me, t.user.name]);
	if (built) throw new OpError(403, 'own_work: whoever built or held this intent cannot review it');
}

/** The newest READY, still without a verdict and still to be submitted. */
async function reviewable(ctx: OpContext, id: string, head: string) {
	const r = await standingOf(ctx, id);
	if (!r) throw new OpError(400, 'no_ready: nobody said READY for this intent');
	if (r.head !== head)
		throw new OpError(400, `moved: READY now names ${r.head}. Review that commit, not ${head}`);
	if (r.marks.voided)
		throw new OpError(400, 'void: this READY was taken back. It takes a new one to be reviewed');
	if (r.verdict) throw new OpError(400, 'reviewed: this commit has its review');
	return r;
}

async function stillOpen(ctx: OpContext, r: Standing) {
	const forge = ctx.ports.forge;
	if (!forge) throw new OpError(400, 'no_forge');
	const facts = (await forge.pulls([r.pr_number], true))[r.pr_number];
	if (facts) await keepPr(ctx, r.pr_number, facts.open?.head ?? null, facts);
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
			"Record the one verdict on a READY commit: ready, or findings with what to repair. Only the reviewer live started for this READY may, with the task id its start text names, or a person who did not build it. summary says what you tried and what happened, or the findings with file and line. Read intent.get first: its review holds the exact head, the builder's answers and what earlier rounds said. proposes adds a question the shared list should have asked, as a proposal a person sees. Live binds the verdict to this READY and to your session. ready makes live submit it at once, findings go back to the builder.",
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
			needSession(ctx);
			const id = await intentId(ctx, i.intent);
			// GitHub is asked before the lock. What it said is checked again when live submits.
			await stillOpen(ctx, await reviewable(ctx, id, i.head));
			await transaction(ctx, async (t) => {
				await lockApproval(t, id);
				const r = await reviewable(t, id, i.head);
				await assertReviewer(t, r, i.task);
				// A person was faster than the start: nobody needs to be asked any more.
				await t.db.query(
					`UPDATE forge_outbox SET error = 'withdrawn: reviewed', sent_at = now()
					 WHERE kind = 'review' AND body->>'of' = $1 AND error = '${WAITING}'`,
					[r.ready]
				);
				const ready = i.verdict === 'ready';
				await appendTrace(t, {
					about: [id],
					kind: 'tested',
					title: `Review ${r.round}: ${ready ? 'ready' : 'changes asked'} at ${i.head.slice(0, 8)}`,
					summary: i.summary,
					outcome: ready ? 'ok' : 'fail',
					data: {
						fact: 'review',
						of: r.ready,
						head: i.head,
						pr: r.pr_number,
						verdict: i.verdict,
						round: r.round,
						by: isAgent(t.user) ? 'reviewer' : 'person'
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
			});
			await drive(ctx, id);
			const r = (await standingOf(ctx, id))!;
			return { id: r.verdict!.id, says: nextStep(r, r).says };
		}
	})
];
