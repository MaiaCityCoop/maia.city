// Read-only inputs for pipeline.health. A stalled PR remains visible until resolved.
import type { PrFacts } from '../stall';
import type { PrFacts as Stored } from '../forge';
import { HOLDABLE } from '../intent-lifecycle';
import type { OpContext } from './registry';

type Row = {
	id: string;
	pr_number: number;
	name: string;
	held: boolean;
	facts: Stored;
	revision: PrFacts['revision'];
	open: boolean;
};

/** The facts needs() reads, from what live stores of a PR. */
export function factsOf(r: Row, now: number): PrFacts {
	const f = r.facts;
	return {
		number: r.pr_number,
		draft: !!f.draft,
		labels: f.labels ?? [],
		mergeable: f.conflict ? 'dirty' : 'clean',
		// Unknown: not quiet (only a draft silent for an hour is).
		pushedAt: f.pushed_at ?? new Date(now).toISOString(),
		revision: r.revision,
		openTodos: r.open,
		checks: (f.checks ?? []).map((c) => ({
			name: c.name,
			conclusion: c.state === 'failed' ? 'failure' : c.state === 'passed' ? 'success' : null
		})),
		changesRequested: !!f.changes_requested,
		intent: { name: r.name, held: r.held }
	};
}

// Green membership belongs to the intent even if its PR moves. A failure only
// describes the matching head. An orphan verified row proves neither.
export async function openPrs(ctx: OpContext) {
	return ctx.db.query<Row>(
		`SELECT i.id, i.pr_number::int AS pr_number, 'I-' || i.seq AS name, f.facts,
 CASE WHEN d.verified_snapshot IS NOT NULL AND d.state='verified' THEN d.state
      WHEN d.head=f.head_sha THEN nullif(d.state,'verified') END AS revision,
 EXISTS(SELECT FROM ref r JOIN todo t ON t.id=r.to_id WHERE r.from_id=i.id AND r.rel='todo' AND NOT t.done) AS open,
		        EXISTS (SELECT 1 FROM claim c WHERE c.intent_id = i.id AND c.holder IS NOT NULL
		                AND c.expires_at > now()) AS held
		 FROM intent i JOIN pr_facts f ON f.pr_number = i.pr_number LEFT JOIN delivery.board d ON d.intent=i.id
		 WHERE i.state = ANY($1::text[])
		 ORDER BY i.pr_number`,
		[HOLDABLE]
	);
}
