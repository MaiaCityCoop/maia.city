// I-144: what an intent still owes before it may merge. One rule for the judge's check on the
// intent's PR (gate.finish) and for intent.move past working: todos neither done nor dropped, and
// the intent's own gates without a passing verdict.
import type { CiClaims } from '../ci';
import type { OpContext } from './registry';

/** CI runs these runners (I-209: proof too, with the pinned Lean); review and manual gates are judged elsewhere. */
export const RUNNABLE = ['test', 'metric', 'proof'];

/**
 * I-67, I-222: gates a push job reports after merge, by the spec.path each must name: a stage's
 * time, and the runtime invariant count on next. Never planned, and never open work on their own
 * PR, which cannot have measured them.
 */
export const REPORTED: Record<string, RegExp> = {
	duration: /^stage\/(main|next|live)$/,
	runtime: /^runtime\/invariants$/,
	// I-379: the planned gates whose locked source is not main's committed file, on main's push.
	divergence: /^divergence\/gate-sources$/
};
export const POST_MERGE = Object.keys(REPORTED);
/** Every runner a gate may name: CI's, the judged-elsewhere ones, and the reported ones. */
export const RUNNERS = [...RUNNABLE, 'review', 'manual', ...POST_MERGE] as [string, ...string[]];

/** States an intent reaches only with nothing open, in order after working (the lifecycle's). */
export { DELIVERED } from '../intent-lifecycle';

export async function openTodos(ctx: OpContext, intent: string) {
	return await ctx.db.query<{ title: string }>(
		`SELECT t.title FROM ref r JOIN todo t ON t.id = r.to_id
		 WHERE r.from_id = $1 AND r.rel = 'todo' AND NOT t.done ORDER BY r.position`,
		[intent]
	);
}

/**
 * The open work of an intent, as 'todo: <title>' and 'gate: G-n', in board order. With a run,
 * a gate counts green only with a passing newest verdict on that run's commit, whichever version
 * the run measured (a gate CI does not run, such as a review, by its newest verdict anywhere);
 * without a run, by its newest verdict. I-295: a gate the intent proposes a version of counts only
 * by verdicts of that version, so one proposed after the run is open until a run measures it.
 * A gate measured only after merge (POST_MERGE) is never open.
 */
export async function openWork(
	ctx: OpContext,
	intent: string,
	run?: Pick<CiClaims, 'sha' | 'ref'>
): Promise<string[]> {
	const todos = await openTodos(ctx, intent);
	const gates = await ctx.db.query<{ name: string }>(
		`SELECT 'G-' || g.seq AS name FROM ref r JOIN gate g ON g.id = r.to_id
		 WHERE r.from_id = $1 AND r.rel = 'requires' AND g.state <> 'retired'
		   AND NOT g.runner = ANY($5::text[])
		   AND (SELECT v.pass FROM verdict v
		        WHERE v.gate_id = g.id
		          AND ($2::text IS NULL OR NOT g.runner = ANY($4::text[])
		               OR (v.commit_sha = $2 AND v.ref = $3))
		          AND v.def_hash = coalesce(
		                (SELECT c.def_hash FROM gate_change c
		                 WHERE c.intent_id = $1 AND c.gate_id = g.id AND c.applied_at IS NULL),
		                v.def_hash)
		        ORDER BY v.at DESC, v.xmin::text::bigint DESC LIMIT 1) IS NOT TRUE
		 ORDER BY g.seq`,
		[intent, run?.sha ?? null, run?.ref ?? null, RUNNABLE, POST_MERGE]
	);
	return [...todos.map((t) => `todo: ${t.title}`), ...gates.map((g) => `gate: ${g.name}`)];
}
