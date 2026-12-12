// I-299: an intent's PR is opened by live, not by a workflow runner. The session holding the intent
// asks with intent.pr; live records one 'pr' write for the intent's branch in the outbox, and the
// forge opens (or updates, and marks ready) the PR into main as the App, so avenMAIA is its author
// and no person is mailed for its merge (I-124). GitHub's opened delivery links it to the intent by
// its title (I-256), which must name the intent.
import * as z from 'zod';
import { getForge } from '../forge';
import { digest } from '../gates';
import { config, isPglite } from '../config';
import { waitsOf } from './needs';
import { openTodos } from './open-work';
import { send } from './forge-outbox';
import { heldBranch } from './gate-from-branch';
import { editing, intentKey, holderOf } from './intents';
import { defineOp, OpError } from './registry';

const PROTECTED = new Set(['main', 'next', 'live']);

/** Only a feature branch may get an intent PR. */
const featureBranch = (b: string) => /^[\w][\w./-]*$/.test(b) && !PROTECTED.has(b);

export const intentPrOps = [
	defineOp({
		name: 'intent.submit',
		kind: 'mutation',
		description:
			'Manually admit the exact reviewed head of a claimed working intent to Live verification. Requires its own approved main PR. This never approves or deploys a release.',
		input: z.strictObject({ intent: intentKey, head: z.string().regex(/^[0-9a-f]{40}$/) }),
		run: async (ctx, i) => {
			if (!config.github.acceptSnapshots && !isPglite) throw new OpError(403, 'not_live');
			return editing(ctx, i.intent, async (t, id) => {
				const branch = await heldBranch(t, id);
				if (!featureBranch(branch)) throw new OpError(400, 'bad_branch');
				const [intent] = await t.db.query<{
					pr_number: number;
					state: string;
					needs_decision: string | null;
				}>('SELECT pr_number,state,needs_decision FROM intent WHERE id=$1 FOR UPDATE', [id]);
				if (intent.state !== 'working' || !intent.pr_number || intent.needs_decision)
					throw new OpError(400, 'not_ready');
				const forge = getForge();
				if (!forge) throw new OpError(400, 'no_forge');
				const approval = (await forge.pulls([intent.pr_number], true))[intent.pr_number]?.approved;
				if (!approval || approval.head !== i.head || approval.branch !== branch || !approval.review)
					throw new OpError(403, 'unreviewed_head');
				if ((await waitsOf(t, [id])).get(id)?.length || (await openTodos(t, id)).length)
					throw new OpError(400, 'open_work');
				const [installed] = await t.db.query(
					"SELECT to_regclass('delivery.stream') IS NOT NULL AS ready"
				);
				if (!installed.ready) throw new OpError(400, 'verification_not_installed');
				const review = digest('review', [id, intent.pr_number, approval]);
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
			"I-299: open the PR of the intent you hold, or update it: live opens it from intent.branch into main as the GitHub App (author avenMAIA) through its outbox, updates the title and body of one already open, and marks a draft ready unless draft is true. Push the branch first. The title must end with the intent's name, as in \"What changed (I-123)\": GitHub's opened delivery links the PR to the intent by it (read pr_number with intent.get a few seconds later). Only the session holding the intent's claim may call it (not_holder). Answers sent: 'sent' (GitHub has it), 'queued' (it waits in the outbox under GitHub's budget and is sent by itself) or 'none' (no forge here). An intent PR lands by squash once its checks pass; live switches auto-merge on.",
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
					branch,
					title: i.title,
					body: i.body,
					draft: i.draft
				});
				return { sent, branch };
			})
	})
];
