import * as z from 'zod';
import { getForge } from '../forge';
import { STATE_IS, STATE_IN, HOLDABLE } from '../intent-lifecycle';
import { digest } from '../gates';
import { config, isPglite } from '../config';
import { waitsOf } from './needs';
import { openTodos } from './open-work';
import { send } from './forge-outbox';
import { heldBranch, heldRevision } from './gate-from-branch';
import { editing, intentKey, holderOf, intentId } from './intents';
import { snapshotsActive } from './delivery';
import { defineOp, OpError, type OpContext } from './registry';

const PROTECTED = new Set(['main', 'next', 'live']);

/** Only a feature branch may get an intent PR. */
const featureBranch = (b: string) => /^[\w][\w./-]*$/.test(b) && !PROTECTED.has(b);

// The holder requested this exact intent and branch. A late outbox response
// cannot replace a manual assignment or attach to a different branch.
export async function linkRequestedPr(ctx: OpContext, id: string, branch: string, number: number) {
	if (!Number.isSafeInteger(number) || number <= 0) throw Error('Invalid PR receipt');
	await ctx.db.query(
		`UPDATE intent SET pr_number=$3,updated_at=now()
 WHERE id=$1 AND branch=$2 AND pr_number IS NULL AND ${STATE_IN('state', HOLDABLE)}`,
		[id, branch, number]
	);
}

export const intentPrOps = [
	defineOp({
		name: 'intent.submit',
		kind: 'mutation',
		description:
			'Manually admit the exact reviewed head of a claimed working intent to Live verification. Requires its own approved main PR. This never approves or deploys a release.',
		input: z.strictObject({ intent: intentKey, head: z.string().regex(/^[0-9a-f]{40}$/) }),
		run: async (ctx, i) => {
			if (!config.github.acceptSnapshots && !isPglite) throw new OpError(403, 'not_live');
			const id = await intentId(ctx, i.intent);
			const { branch, pr } = await heldRevision(ctx, id);
			if (!featureBranch(branch)) throw new OpError(400, 'bad_branch');
			if (!pr) throw new OpError(400, 'not_ready');
			// Read GitHub without holding a database lease lock. Recheck the PR and holder inside the edit.
			const forge = getForge();
			if (!forge) throw new OpError(400, 'no_forge');
			const approval = (await forge.pulls([pr], true))[pr]?.approved;
			if (!approval || approval.head !== i.head || approval.branch !== branch || !approval.review)
				throw new OpError(403, 'unreviewed_head');
			return editing(ctx, id, async (t, id) => {
				const [ready] = await t.db.query(
					`SELECT id FROM intent WHERE id=$1 AND branch=$2 AND pr_number=$3 AND ${STATE_IS('state', 'working')} AND needs_decision IS NULL FOR UPDATE`,
					[id, branch, pr]
				);
				if (!ready) throw new OpError(400, 'not_ready');
				if ((await waitsOf(t, [id])).get(id)?.length || (await openTodos(t, id)).length)
					throw new OpError(400, 'open_work');
				const review = digest('review', [id, pr, approval]);
				const [row] = await t.db.query<{ revision: string }>(
					`SELECT delivery.admit($1,$2,$3)::text AS revision FROM delivery.stream
WHERE EXISTS(SELECT 1 FROM claim WHERE intent_id=$1 AND holder=$4 AND expires_at>clock_timestamp())`,
					[id, i.head, review, holderOf(t)]
				);
				if (!row) throw new OpError(403, 'not_admitted');
				return { ...row, head: i.head, review };
			});
		}
	}),
	defineOp({
		name: 'intent.pr',
		kind: 'mutation',
		description:
			"Open or update the claimed branch's PR into main through Live. The title must end in (I-123) for that intent. In snapshot mode Live links the returned PR number to the requested intent. Submit its approved head with intent.submit. Automatic squash applies only before cutover. Returns sent, queued or none.",
		input: z.object({
			intent: intentKey,
			title: z.string().min(1).max(256),
			body: z.string().max(60_000).default(''),
			draft: z.boolean().default(false)
		}),
		run: (ctx, i) =>
			editing(ctx, i.intent, async (ctx, id) => {
				const branch = await heldBranch(ctx, id);
				if (!featureBranch(branch))
					throw new OpError(400, `bad_input: no intent PR may come from "${branch}"`);
				const [row] = await ctx.db.query<{ seq: string }>(
					'SELECT seq::text AS seq FROM intent WHERE id = $1',
					[id]
				);
				if (!new RegExp(`\\(I-${row!.seq}\\)\\s*$`).test(i.title))
					throw new OpError(400, `bad_input: the title must end with "(I-${row!.seq})"`);
				const sent = await send(ctx, {
					kind: 'pr',
					...((await snapshotsActive(ctx)) ? { intent: id } : {}),
					branch,
					title: i.title,
					body: i.body,
					draft: i.draft
				});
				return { sent, branch };
			})
	})
];
