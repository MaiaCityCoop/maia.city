import type { OpContext } from './registry';

/** CI runs these runners (I-209: proof too, with the pinned Lean); review and manual gates are judged elsewhere. */
export const RUNNABLE = ['test', 'metric', 'proof'];

// Historical reports remain readable. They have no writer and cannot block current work.
export const HISTORICAL = ['duration', 'runtime', 'divergence'];
export const RUNNERS = [...RUNNABLE, 'review', 'manual'] as const;

/** States an intent reaches only with nothing open, in order after working (the lifecycle's). */
export { DELIVERED } from '../intent-lifecycle';

export async function openTodos(ctx: OpContext, intent: string) {
	return await ctx.db.query<{ title: string }>(
		`SELECT t.title FROM ref r JOIN todo t ON t.id = r.to_id
		 WHERE r.from_id = $1 AND r.rel = 'todo' AND NOT t.done ORDER BY r.position`,
		[intent]
	);
}

export async function openWork(ctx: OpContext, intent: string): Promise<string[]> {
	const todos = await openTodos(ctx, intent);
	const gates = await ctx.db.query<{ name: string }>(
		`SELECT 'G-' || g.seq AS name FROM ref r JOIN gate g ON g.id = r.to_id
		 WHERE r.from_id = $1 AND r.rel = 'requires' AND g.state <> 'retired'
		   AND NOT g.runner = ANY($2::text[])
		   AND (SELECT v.pass FROM verdict v
		        WHERE v.gate_id = g.id
		          AND v.def_hash = coalesce(
		                (SELECT c.def_hash FROM gate_change c
		                 WHERE c.intent_id = $1 AND c.gate_id = g.id AND c.applied_at IS NULL),
		                v.def_hash)
		        ORDER BY v.at DESC, v.xmin::text::bigint DESC LIMIT 1) IS NOT TRUE
		 ORDER BY g.seq`,
		[intent, HISTORICAL]
	);
	return [...todos.map((t) => `todo: ${t.title}`), ...gates.map((g) => `gate: ${g.name}`)];
}
