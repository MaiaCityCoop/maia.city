// I-259, I-285: live wakes stalled work itself; nothing waits on a GitHub schedule or a label. The
// rule is needs() (api/stall.ts); the facts are live's own: pr_facts, which GitHub's webhook and the
// healing pass keep current, the intent's claim, and the outbox, which remembers when live last fired
// the intent's worker. A PR that needs its worker wakes it: its intent actor (I-265) fires the Maia
// cloud worker task through the outbox (the claudeTasks adapter and its budget) naming the intent, its PR and why, and
// a trace record on the intent. By event: a delivery about a PR sweeps that PR; one that says main
// moved sweeps every open intent PR (a merge can make any of them conflict). By schedule: the
// pipeline actor's survey (I-266) sweeps them all, and fires the worker again for a delegation whose
// PR never opened. Without the task's token nothing is fired, so nothing is swept.
import { getFire } from '../cloud-worker';
import { log } from '../log';
import { needs, type PrFacts } from '../stall';
import type { Forge } from '../forge';
import { HOLDABLE } from './intents';
import type { OpContext } from './registry';
import { relaunchPending, wakeAll } from './worker';

/** What pr_facts stores of a PR: what the forge read (api stays below src, G-249). */
type Stored = Awaited<ReturnType<Forge['pulls']>>[number];

type Row = {
	id: string;
	pr_number: number;
	name: string;
	held: boolean;
	facts: Stored;
	woken_at: string | null;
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
		wokenAt: r.woken_at,
		checks: (f.checks ?? []).map((c) => ({
			name: c.name,
			conclusion: c.state === 'failed' ? 'failure' : c.state === 'passed' ? 'success' : null,
			output: { title: c.title ?? null }
		})),
		changesRequested: !!f.changes_requested,
		intent: { name: r.name, held: r.held }
	};
}

/** Every open intent PR live has facts for (or only these), with its intent, claim and last wake. */
export async function openPrs(ctx: OpContext, only?: number[]) {
	return ctx.db.query<Row>(
		`SELECT i.id, i.pr_number::int AS pr_number, 'I-' || i.seq AS name, f.facts,
		        EXISTS (SELECT 1 FROM claim c WHERE c.intent_id = i.id AND c.holder IS NOT NULL
		                AND c.expires_at > now()) AS held,
		        (SELECT max(coalesce(o.sent_at, now())) FROM forge_outbox o
		         WHERE o.key = 'fire:' || i.id)::text AS woken_at
		 FROM intent i JOIN pr_facts f ON f.pr_number = i.pr_number
		 WHERE i.state = ANY($1::text[]) AND ($2::int[] IS NULL OR i.pr_number = ANY($2::int[]))
		 ORDER BY i.pr_number`,
		[HOLDABLE, only ?? null]
	);
}

/**
 * Wakes the worker of every open intent PR (or only these) that needs it; says which and why. A fire
 * for the intent still in the outbox, or sent within the hour, counts as woken: no second fire.
 */
export async function sweepStalled(ctx: OpContext, only?: number[], now = Date.now()) {
	if ((only && !only.length) || !getFire()) return [];
	const rows = await openPrs(ctx, only);
	const due = rows
		.map((r) => ({ r, why: needs(factsOf(r, now), now) }))
		.filter((d): d is { r: Row; why: string } => !!d.why);
	await wakeAll(
		ctx,
		due.map(({ r, why }) => ({ id: r.id, name: r.name, pr: r.pr_number, why }))
	);
	const woken = due.map(({ r, why }) => `#${r.pr_number} (${r.name}): ${why}`);
	if (woken.length) log('info', 'stall.woken', { woken });
	return woken;
}

/** The schedule's pass: every open intent PR swept, and delegations whose PR never opened fired again. */
export async function sweepAll(ctx: OpContext) {
	const woken = await sweepStalled(ctx);
	const refired = await relaunchPending(ctx);
	return { woken, refired };
}

type Delivery = {
	ref?: string;
	check_suite?: { head_branch?: string | null };
	workflow_run?: { head_branch?: string | null; event?: string };
};

/** A delivery that says main moved: a push to it, or a check suite or workflow run on its head. */
export function mainMoved(event: string, p: Delivery) {
	if (event === 'push') return p.ref === 'refs/heads/main';
	if (event === 'check_suite') return p.check_suite?.head_branch === 'main';
	if (event === 'workflow_run')
		return p.workflow_run?.head_branch === 'main' && p.workflow_run.event === 'push';
	return false;
}
