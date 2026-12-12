// I-61: the facts of every open PR. I-220: GitHub's webhook stores them in pr_facts as they
// change; this reads them, and the board follows the same rows live (intent.live_prs).
import * as z from 'zod';
import { QUESTION, REVISION_FIELDS, REVISION_FROM, type Revision } from './delivery';
import { UNMET } from './needs';
import type { PrFacts, PrSnapshot } from '../shared';
import { IS_HOLDABLE } from '../intent-lifecycle';
import { intentKey, intentId } from './intent-edit';
import { defineOp, one } from './registry';

export const prOps = [
	defineOp({
		name: 'intent.pr_status',
		kind: 'query',
		description:
			"What each intent's open PR waits on, by intent id: conflict, review (a person's approval), queued and checks, as GitHub's webhook last reported them (only live receives it).",
		input: z.object({}),
		run: async (ctx) => {
			// I-220: written by GitHub's webhook (and the reconcile pass's refresh), not asked of GitHub.
			const rows = await ctx.db.query<{ id: string; facts: PrFacts }>(
				`SELECT i.id, f.facts FROM intent i JOIN pr_facts f ON f.pr_number = i.pr_number
				 WHERE ${IS_HOLDABLE('i.state')}`
			);
			return Object.fromEntries(rows.map((r) => [r.id, r.facts])) as Record<string, PrFacts>;
		}
	}),
	// I-253: a worker waits on live, not on GitHub. Once a minute it asks what changed for its
	// intent since it last asked (its PR's checks, conflict and review as GitHub's webhook reported
	// them, its state, unread messages); GitHub is read only to learn why a check failed.
	defineOp({
		name: 'intent.changes',
		kind: 'query',
		description:
			'What changed for an intent since a time (since: the at of the last answer): its state, Live revision, PR head and facts, and unread messages. Pass at as since and echo revision_cursor on each poll so delivery transitions are detected independently of GitHub.',
		input: z.object({
			intent: intentKey,
			since: z.iso.datetime({ offset: true }).optional(),
			revision_cursor: z.string().max(256).nullable().optional()
		}),
		run: async (ctx, { intent, since, revision_cursor }) => {
			const id = await intentId(ctx, intent);
			const row = await one(
				ctx.db.query<Changes>(
					`SELECT now() AS at, i.state, i.state_since, i.pr_number, ${REVISION_FIELDS}, f.facts,
				        f.updated_at AS facts_at,
				        (SELECT count(*)::int FROM inbox m WHERE m.intent_id = i.id AND m.read_at IS NULL) AS unread
				 ${REVISION_FROM} WHERE i.id = $1`,
					[id]
				)
			);
			const after = (t: string | Date | null) => !!t && (!since || +new Date(t) > +new Date(since));
			const cursor = row.revision_head
				? [row.revision_head, row.revision_state, row.phase, row.verified_snapshot].join('/')
				: null;
			const changed =
				!since ||
				cursor !== (revision_cursor ?? null) ||
				after(row.state_since) ||
				after(row.facts_at) ||
				row.unread > 0;
			return { ...row, revision_cursor: cursor, changed };
		}
	}),
	// I-319: one PR's snapshot with Live verification for the exact open head, null when
	// live holds none (a closed PR's row goes). A public repository's PR state, read by
	// scripts/wait-pr.ts through GET /pr/<number> instead of asking GitHub.
	defineOp({
		name: 'pipeline.pr',
		kind: 'query',
		description:
			"One PR's snapshot (head_sha, facts: checks, conflict, review, base) and its Live revision status, or null when it holds none; public, for scripts/wait-pr.ts.",
		input: z.object({ pr: z.number().int().positive() }),
		run: async (ctx, { pr }) => {
			const [row] = await ctx.db.query<PrSnapshot>(
				`SELECT f.head_sha,f.facts,f.updated_at,
 CASE WHEN (${QUESTION}) IS NOT NULL OR EXISTS(
   SELECT FROM intent_need n JOIN intent x ON x.id=n.need_id
   WHERE n.intent_id=i.id AND ${UNMET})
   THEN 'blocked'
 WHEN d.head IS DISTINCT FROM f.head_sha THEN NULL
 WHEN EXISTS(SELECT FROM unnest(d.needs) AS pinned(id)
     WHERE NOT EXISTS(SELECT FROM delivery.change dep WHERE dep.id=pinned.id AND dep.state='verified'))
   THEN 'blocked'
 WHEN d.state='verified' AND d.verified_snapshot IS NULL
   THEN NULL
 ELSE d.state END AS revision
 FROM pr_facts f LEFT JOIN intent i ON i.pr_number=f.pr_number
 LEFT JOIN delivery.board d ON d.intent=i.id
 WHERE f.pr_number=$1`,
				[pr]
			);
			return row ?? null;
		}
	})
];

type Changes = Revision & {
	at: string;
	state: string;
	state_since: string;
	pr_number: number | null;
	facts: PrFacts | null;
	facts_at: string | null;
	unread: number;
};
