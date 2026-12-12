// I-287: live's worker starts spread over the cloud worker's tasks. Each task keeps its own hourly
// budget, including unconfirmed starts. A fire goes to the task with the most left. A task
// that refuses it (429) hands it to the next for the rest of the drain, and the start's trace names
// the task and the tasks this live has no token for. The outbox (forge-outbox.ts) calls these.
import { fireTasks, getFire, type Fire, type Task } from '../cloud-worker';
import { config } from '../config';
import { log } from '../log';
import { type FireWrite, failureOf } from '../outbox';
import { Unconfirmed } from '../outbox/failure';
import { alone, inTransaction } from './tx';
import { appendTrace } from './intents';
import type { OpContext } from './registry';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * I-287: each reachable worker task's own starts left this hour. A fire sent before tasks were
 * named counts against the first task, the only one there was.
 */
export async function taskRoom(ctx: OpContext): Promise<Map<string, number>> {
	const { tasks, taskPerHour, firesPerMinute, firesPerHour } = config.cloudWorker;
	const used = await ctx.db.query<{ task: string; n: number; recent: number }>(
		`SELECT coalesce(task, $1) AS task, count(*)::int AS n,
		        count(*) FILTER (WHERE charged > now() - interval '1 minute')::int AS recent
		 FROM (SELECT task, coalesce(sent_at, CASE WHEN task IS NOT NULL THEN parked_at END) AS charged
		       FROM forge_outbox WHERE adapter = 'claudeTasks') charges
		 WHERE charged > now() - interval '1 hour' GROUP BY 1`,
		[tasks[0].id]
	);
	const full =
		used.reduce((n, r) => n + r.recent, 0) >= firesPerMinute ||
		used.reduce((n, r) => n + r.n, 0) >= firesPerHour;
	const by = new Map(used.map((u) => [u.task, u.n]));
	return new Map(
		fireTasks().map((t) => [t.id, full ? 0 : Math.max(0, taskPerHour - (by.get(t.id) ?? 0))])
	);
}

/** A non-idempotent POST needs a committed reservation before I/O. While its outcome is
 * unknown the unsent row owns its key indefinitely. Its timestamp charges the rate window. */
async function reserve(ctx: OpContext, rowId: string, w: FireWrite, task: string) {
	if (inTransaction(ctx)) return false;
	return alone(
		ctx,
		'outbox:claudeTasks',
		async (t) => {
			if (!(await taskRoom(t)).get(task)) return false;
			const rows = await t.db.query(
				`UPDATE forge_outbox SET task = $2, parked_at = clock_timestamp(), not_before = 'infinity',
				        error = 'Worker acknowledgement pending. Reconcile before retry.'
				 WHERE id = $1 AND body = $3::jsonb AND adapter = 'claudeTasks'
				   AND sent_at IS NULL AND task IS NULL RETURNING id`,
				[rowId, task, JSON.stringify(w)]
			);
			return rows.length === 1;
		},
		false
	);
}

/**
 * I-366: PR check runs waiting for a runner, as the webhook and the reconcile pass last read them
 * (pr_facts). This is GitHub's real queue; workers at work are not, they code most of the time.
 */
export async function checksQueued(ctx: OpContext): Promise<number> {
	const [n] = await ctx.db.query<{ n: number }>(
		`SELECT count(*)::int AS n FROM pr_facts, jsonb_array_elements(facts->'checks') c
		 WHERE c->>'waiting' = 'true'`
	);
	return n!.n;
}

/** I-366: whether a drain holds intent starts, read once per drain (keyed by its task room). */
const held = new WeakMap<Map<string, number>, number | null>();

/**
 * I-287: fires a start at the task with the most budget left; a task that says slow down is passed
 * over for the rest of the drain and the next one is asked. Says which task took it. I-366: an
 * intent's start waits while more than queuedChecks checks wait for a runner; the watcher's (it
 * pushes nothing) never.
 */
export async function deliverFire(
	ctx: OpContext,
	w: FireWrite,
	left: Map<string, number>,
	rowId: string
) {
	const fire = getFire();
	if (!fire) throw new Error('no_fire');
	if (UUID.test(w.intent)) {
		if (!held.has(left)) {
			const queued = await checksQueued(ctx);
			held.set(left, queued > config.cloudWorker.queuedChecks ? queued : null);
		}
		const queued = held.get(left);
		if (queued != null) throw new Error(`waits: ${queued} checks wait for a GitHub runner`);
	}
	const tasks = new Map(fireTasks().map((t) => [t.id, t] as [string, Task]));
	let refusal: Error | null = null;
	for (;;) {
		const [id] = [...left].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0] ?? [];
		const task = id ? tasks.get(id) : undefined;
		if (!task) throw refusal ?? new Error('waits: no worker task has room this hour');
		const rejected = await attempt(ctx, rowId, w, task, fire);
		if (!rejected) {
			left.set(task.id, left.get(task.id)! - 1);
			return task.id;
		}
		log('warn', 'forge.task_refused', { task: task.id, error: rejected });
		left.set(task.id, 0);
		refusal = rejected;
	}
}

// A clear rejection releases one reservation. Keep it through every other failure,
// including process death between remote acceptance and recording the receipt.
async function attempt(ctx: OpContext, rowId: string, w: FireWrite, task: Task, fire: Fire) {
	if (!(await reserve(ctx, rowId, w, task.id)))
		throw new Error('waits: worker reservation unavailable');
	try {
		await fire(w.text, task);
		return null;
	} catch (error) {
		if (
			!(error instanceof Error) ||
			!/^claude \/fire: (401|403|404|410|422|429)$/.test(error.message)
		)
			throw new Unconfirmed('Worker acknowledgement unknown. Reconcile before retry.', {
				cause: error
			});
		await ctx.db.query(
			`UPDATE forge_outbox SET task = NULL, parked_at = NULL, error = NULL, not_before = now() + interval '1 minute'
			 WHERE id = $1 AND task = $2 AND sent_at IS NULL`,
			[rowId, task.id]
		);
		if (failureOf(error, 1) !== 'throttled') throw error;
		return error;
	}
}

/** I-287: each start's trace names the task it went to, and the tasks this live cannot reach. */
export async function traceStarts(
	ctx: OpContext,
	sent: { body: { kind: string }; task?: string }[]
) {
	const fires = sent.filter(
		(r) => r.body.kind === 'fire' && r.task && UUID.test((r.body as FireWrite).intent)
	);
	if (!fires.length) return;
	const reached = new Set(fireTasks().map((t) => t.id));
	const skipped = config.cloudWorker.tasks.filter((t) => !reached.has(t.id)).map((t) => t.id);
	for (const r of fires)
		await appendTrace(ctx, {
			about: [(r.body as FireWrite).intent],
			kind: 'note',
			title: (r.body as FireWrite).did ?? 'Cloud worker started: live fired its task',
			description: `Task ${r.task} took it.${skipped.length ? ` Skipped ${skipped.join(', ')}: their tokens are not set on this live.` : ''}`,
			outcome: 'ok'
		});
}
