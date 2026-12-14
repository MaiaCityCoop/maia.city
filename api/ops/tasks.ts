// I-459: the newest task of each intent, read from the outbox row that reserved it, the claim, the
// question, the PR and the trace. One query for the board's live feed and for every op.
import { IS_DELIVERED, IS_OPEN } from '../intent-lifecycle';
import { taskState, taskText, underWay, type TaskFacts, type TaskState } from '../shared';
import type { OpContext } from './registry';

/** The outbox kinds that hand an intent to an agent (api/outbox/agents.ts). */
const HANDED = "('start','tell')";

/** One row per intent ever delegated, its newest task. A live query: no clock, no view. */
export const TASKS_SQL = `SELECT o.id, i.id AS intent_id, 'I-' || i.seq AS intent, o.kind,
 o.body->>'agent' AS agent, o.body->>'note' AS note, o.task AS place, o.created_at, o.sent_at, o.error,
 ${IS_DELIVERED('i.state')} AS delivered, i.needs_decision AS question, i.pr_number,
 coalesce(c.holder = o.body->>'session', false) AS held, c.claimed_at, c.expires_at,
 (SELECT max(substr(t.title, 7, 40)) FROM ref r JOIN trace t ON t.id = r.from_id
  WHERE r.to_id = i.id AND r.rel = 'about' AND t.at >= o.created_at
   AND t.title ~ '^READY [0-9a-f]{40}( |$)') AS ready
 FROM forge_outbox o JOIN intent i ON i.id::text = o.body->>'intent'
 LEFT JOIN claim c ON c.intent_id = i.id
 WHERE o.kind IN ${HANDED} AND ${IS_OPEN('i.state')}
  AND NOT EXISTS (SELECT 1 FROM forge_outbox p WHERE p.kind IN ${HANDED}
   AND p.body->>'intent' = o.body->>'intent' AND p.seq > o.seq)
 ORDER BY o.seq`;

/** Every intent's newest task, or only those of the given intents. */
export const tasksOf = (ctx: OpContext, ids: string[] | null = null) =>
	ctx.db.query<TaskFacts>(
		`SELECT * FROM (${TASKS_SQL}) t WHERE $1::uuid[] IS NULL OR t.intent_id = ANY($1::uuid[])`,
		[ids]
	);

export const taskOf = async (ctx: OpContext, id: string): Promise<TaskFacts | null> =>
	(await tasksOf(ctx, [id]))[0] ?? null;

/** The task an agent still has, if any. */
export async function activeTask(ctx: OpContext, id: string) {
	const task = await taskOf(ctx, id);
	return task && underWay(taskState(task)) ? task : null;
}

export type Task = {
	id: string;
	agent: string;
	state: TaskState;
	says: string | null;
	note: string | null;
	since: string;
	commit: string | null;
	pr: number | null;
};

/** A task as an answer carries it. */
export const taskView = (t: TaskFacts | null): Task | null =>
	t && {
		id: t.id,
		agent: t.agent,
		state: taskState(t),
		says: taskText(t),
		note: t.note,
		since: t.created_at,
		commit: t.ready,
		pr: t.pr_number
	};
