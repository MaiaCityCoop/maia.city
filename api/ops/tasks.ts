// I-459: the newest task of each intent, read from the outbox row that reserved it, the claim, the
// question, the PR and the trace. One query for the board's live feed and for every op.
import { IS_DELIVERED, IS_OPEN } from '../intent-lifecycle';
import {
	silentSince,
	taskState,
	taskText,
	underWay,
	type TaskFacts,
	type TaskState
} from '../shared';
import type { OpContext } from './registry';

/** The outbox kinds that hand an intent to an agent (api/outbox/agents.ts). */
const HANDED = "('start','tell')";

/** A session id as anyone may read it: enough to tell sessions apart, not enough to sign as one. */
export const SHORT_SESSION = (col: string) =>
	`CASE WHEN length(${col}) > 12 THEN left(${col}, 8) ELSE ${col} END`;

// Found without an index. Measured on PGlite, the lookup every call makes takes 9 ms over 50,000
// kept outbox rows and 30 ms over 200,000. At 60 intents an hour that is about a month; from some
// 500,000 rows on it needs an index on the session, which is a migration.
const FACTS = `o.id, i.id AS intent_id, 'I-' || i.seq AS intent, o.kind,
 o.body->>'agent' AS agent, o.body->>'note' AS note, o.body->>'by' AS asked_by, o.task AS place,
 o.created_at, o.parked_at AS asked_at, o.sent_at, o.error, ${IS_DELIVERED('i.state')} AS delivered,
 i.needs_decision AS question, i.pr_number, coalesce(c.holder = o.body->>'session', false) AS held,
 c.claimed_at, c.expires_at,
 (SELECT substr(t.title, 7, 40) FROM ref r JOIN trace t ON t.id = r.from_id
  WHERE r.to_id = i.id AND r.rel = 'about' AND t.at >= o.created_at AND t.session = o.body->>'session'
   AND t.title ~ '^READY [0-9a-f]{40}( |$)' ORDER BY t.seq DESC LIMIT 1) AS ready`;
const FROM_TASKS = `FROM forge_outbox o JOIN intent i ON i.id::text = o.body->>'intent'
 LEFT JOIN claim c ON c.intent_id = i.id`;

/** One row per open intent ever delegated, its newest task. A live query: no clock, no view. */
export const TASKS_SQL = `SELECT ${FACTS} ${FROM_TASKS}
 WHERE o.kind IN ${HANDED} AND ${IS_OPEN('i.state')}
  AND NOT EXISTS (SELECT 1 FROM forge_outbox p WHERE p.kind IN ${HANDED}
   AND p.body->>'intent' = o.body->>'intent' AND p.seq > o.seq)`;

/**
 * What changes when an open intent page has to be read again. Claims, questions and tasks write a
 * trace record, so its newest one stands for them. A live query.
 */
export const PAGE_SQL = `SELECT i.id, i.updated_at,
 (SELECT max(t.seq)::text FROM ref r JOIN trace t ON t.id = r.from_id
  WHERE r.to_id = i.id AND r.rel = 'about') AS trace,
 (SELECT json_agg(json_build_array(d.id, d.title, d.done, d.dropped) ORDER BY d.id)
  FROM ref r JOIN todo d ON d.id = r.to_id WHERE r.from_id = i.id AND r.rel = 'todo') AS todos,
 (SELECT json_agg(q.to_id ORDER BY q.to_id) FROM ref q WHERE q.from_id = i.id AND q.rel = 'requires') AS gates,
 (SELECT json_agg(json_build_array(p.from_id, p.to_id) ORDER BY p.from_id, p.to_id)
  FROM ref r JOIN ref p ON p.from_id = r.to_id AND p.rel = 'about'
  WHERE r.from_id = i.id AND r.rel = 'todo') AS proofs
 FROM intent i WHERE i.id = $1::uuid`;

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
	/** The last sign of life, once the agent has said nothing for 15 minutes. */
	silent_since: string | null;
	note: string | null;
	since: string;
	commit: string | null;
	/** Who decided it: a person, or which agent session for whom. */
	asked_by: string | null;
	pr: number | null;
};

/** A task as an answer carries it. */
export const taskView = (t: TaskFacts | null): Task | null =>
	t && {
		id: t.id,
		agent: t.agent,
		state: taskState(t),
		says: taskText(t),
		silent_since: silentSince(t),
		note: t.note,
		since: t.created_at,
		commit: taskState(t) === 'canceled' ? null : t.ready,
		asked_by: t.asked_by,
		pr: t.pr_number
	};
