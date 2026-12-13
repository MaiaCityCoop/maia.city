import type { OpContext } from './registry';

/** CI runs these runners (I-209: proof too, with the pinned Lean); review and manual gates are judged elsewhere. */
export const RUNNABLE = ['test', 'metric', 'proof'];

// Historical reports remain readable. They have no writer and cannot block current work.
export const HISTORICAL = ['duration', 'runtime', 'divergence'];
export const RUNNERS = [...RUNNABLE, 'review', 'manual'] as const;

export async function openTodos(ctx: OpContext, intent: string) {
	return await ctx.db.query<{ title: string }>(
		`SELECT t.title FROM ref r JOIN todo t ON t.id = r.to_id
		 WHERE r.from_id = $1 AND r.rel = 'todo' AND NOT t.done ORDER BY r.position`,
		[intent]
	);
}
