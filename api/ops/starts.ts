// I-459: carries out the decisions to start a cloud worker, oldest first and each once. A decision
// waits in the outbox until the service has room; that is the same decision carried out later, not
// a new one. It is marked as asked before the request leaves, so a lost answer is never asked again.
import { CAPACITY } from '../capacity';
import { IS_HOLDABLE } from '../intent-lifecycle';
import { ASKING, WAITING } from '../shared';
import { adapterOf, noWorker, type Handed } from './agents';
import { assign, lockIntent } from './intent-edit';
import { UNMET } from './needs';
import type { OpContext } from './registry';
import { PLACES, stopped } from './start-brake';
import { roomNow } from './start-room';
import { appendTrace } from './trace';
import { inTransaction, transaction } from './tx';

const WAITS = `forge_outbox o JOIN intent i ON i.id::text = o.body->>'intent'
 WHERE o.kind IN ('start', 'review') AND o.error = '${WAITING}'`;

/** The oldest decision whose intent asks nobody. Only an intent's newest counts, and what it needs
 * first must be there before it is built. A review or a repair waits for neither. */
const NEXT = `SELECT o.id, o.not_before <= now() AS due FROM ${WAITS} AND i.needs_decision IS NULL
 AND (coalesce(o.body->>'purpose', 'build') <> 'build'
  OR NOT EXISTS (SELECT 1 FROM intent_need n WHERE n.intent_id = i.id AND ${UNMET}))
 AND NOT EXISTS (SELECT 1 FROM forge_outbox n WHERE n.kind IN ('start', 'tell')
  AND n.body->>'intent' = o.body->>'intent' AND n.seq > o.seq) ORDER BY o.seq LIMIT 1`;

/** Writes one start live makes itself, after of: a READY, or a person's answer (I-484). The outbox
 * carries it out, in order and once. */
export async function queueStart(
	t: OpContext,
	intent: string,
	of: string,
	kind: 'start' | 'review',
	body: object
) {
	// Asked for again: what came before it is over, whoever still holds its id.
	await t.db.query(
		`UPDATE forge_outbox SET error = 'withdrawn: replaced', sent_at = coalesce(sent_at, now())
		 WHERE kind = $1 AND body->>'of' = $2 AND coalesce(error, '') !~ '^(withdrawn|refused)'`,
		[kind, of]
	);
	const missing = noWorker();
	await t.db.query(
		`INSERT INTO forge_outbox (key, kind, adapter, body, error, sent_at)
		 SELECT CASE $2 WHEN 'review' THEN 'review:' || ($3::jsonb->>'of') ELSE 'agent:' || $1 END || '#' || n, $2, 'agents',
		  jsonb_build_object('n', n) || $3::jsonb, $4, CASE WHEN $4 = '${WAITING}' THEN NULL ELSE now() END
		 FROM (SELECT count(*) + 1 AS n FROM forge_outbox WHERE body->>'intent' = $1
		  AND CASE $2 WHEN 'review' THEN kind = 'review' ELSE kind IN ('start', 'tell') END) c`,
		[
			intent,
			kind,
			JSON.stringify({ kind, intent, agent: 'cloud-worker', of, ...body }),
			missing ? `refused: ${missing}` : WAITING
		]
	);
}

/** An intent that was closed or got its PR while its decision waited needs no worker any more. */
async function dropClosed(t: OpContext) {
	const gone = await t.db.query<{ id: string; intent: string }>(
		`UPDATE forge_outbox d SET error = 'withdrawn: no longer needed', sent_at = now()
		 FROM (SELECT o.id, i.id AS intent FROM ${WAITS} AND (NOT (${IS_HOLDABLE('i.state')})
		  OR (coalesce(o.body->>'purpose', 'build') = 'build' AND (i.pr_number IS NOT NULL
		   OR EXISTS (SELECT 1 FROM delivery.change v WHERE v.intent = i.id AND v.state <> 'superseded'))))) g
		 WHERE d.id = g.id RETURNING g.id, g.intent`
	);
	if (gone.length)
		await appendTrace(t, {
			about: gone.map((g) => g.intent),
			kind: 'note',
			title: 'No cloud worker is needed any more',
			description: 'The intent was closed or got its PR while the start waited for room.'
		});
}

/** The oldest waiting decision, marked as asked of the task with the most room. */
const take = (ctx: OpContext) =>
	transaction(ctx, async (t) => {
		await t.db.query(PLACES);
		if (await stopped(t)) return null;
		await dropClosed(t);
		const [first] = await t.db.query<{ id: string; due: boolean }>(NEXT);
		const [room] = first?.due ? await roomNow(t) : [];
		if (!first || !room) return null;
		const [row] = await t.db.query<Handed & { agent: string; place: string }>(
			`UPDATE forge_outbox o SET error = '${ASKING}', task = $2, parked_at = now(), attempts = attempts + 1
			 FROM intent i WHERE o.id = $1 AND o.error = '${WAITING}' AND i.id::text = o.body->>'intent'
			 RETURNING o.id, i.id AS intent, 'I-' || i.seq AS name, o.body->>'agent' AS agent, o.task AS place,
			  CASE WHEN o.kind = 'review' THEN o.body->>'head' END AS review`,
			[first.id, room.place]
		);
		return row ?? null;
	});

/** Writes an outcome on a start being asked for. False: it was withdrawn meanwhile. */
const settle = async (ctx: OpContext, id: string, SET: string, params: unknown[] = []) =>
	(
		await ctx.db.query(
			`UPDATE forge_outbox SET ${SET} WHERE id = $1 AND error = '${ASKING}' RETURNING id`,
			[id, ...params]
		)
	).length === 1;

const said = (
	ctx: OpContext,
	{ id, intent, review }: Handed,
	title: string,
	description: string,
	outcome: 'ok' | 'fail' | 'open'
) =>
	appendTrace(ctx, {
		about: [intent],
		kind: 'note',
		title,
		description,
		outcome,
		// Who knows a review's id is its reviewer, so it is written nowhere before the verdict.
		...(!review && { correlation: id })
	});

/** What a refusal leads to: another task, the queue again when one was only full or the brake is on, or the end. */
const refused = (ctx: OpContext, task: Handed, tried: Map<string, number>) =>
	transaction(ctx, async (t) => {
		await lockIntent(t, task.intent);
		await t.db.query(PLACES);
		const halted = await stopped(t);
		const next = halted ? undefined : (await roomNow(t)).find((p) => !tried.has(p.place));
		if (next)
			return (await settle(t, task.id, 'task = $2, parked_at = now()', [next.place]))
				? next.place
				: null;
		const status = [...tried.values()].at(-1);
		if (halted || [...tried.values()].includes(429)) {
			await settle(
				t,
				task.id,
				`error = '${WAITING}', task = NULL, parked_at = NULL, not_before = now() + make_interval(mins => $2)`,
				// A full service is not asked again at once. A released brake has nothing to wait for.
				[halted ? 0 : 1]
			);
			return null;
		}
		if (await settle(t, task.id, 'error = $2, sent_at = now()', [`refused: ${status}`])) {
			await assign(t, task.intent, null);
			await said(t, task, 'No cloud worker started', `The start was refused (${status}).`, 'fail');
		}
		return null;
	});

/** Asks for one session. True when it started, so the next decision may follow at once. */
async function ask(ctx: OpContext, task: Handed & { agent: string; place: string }) {
	const tried = new Map<string, number>();
	for (let place: string | null = task.place; place; ) {
		const asked = await adapterOf(task.agent).start({ ...task, place });
		if (asked.outcome === 'started') {
			const kept = await settle(ctx, task.id, 'error = NULL, sent_at = now()');
			const what = task.review ? 'reviewer' : 'worker';
			const title = kept ? `Cloud ${what} started` : `A cloud ${what} started after its withdrawal`;
			await said(ctx, task, title, `Task ${place} took it.`, kept ? 'ok' : 'open');
			return true;
		}
		if (asked.outcome === 'unknown') {
			await settle(ctx, task.id, `error = '${ASKING}: no answer'`);
			await said(
				ctx,
				task,
				'Nobody knows whether a cloud worker started',
				task.review
					? 'The task service gave no clear answer. Live does not ask again. A person can ask for another reviewer on the board.'
					: 'The task service gave no clear answer. Live does not ask again. Withdraw it to delegate anew.',
				'open'
			);
			return false;
		}
		tried.set(place, asked.status);
		place = await refused(ctx, task, tried);
	}
	return false;
}

/**
 * Starts what waits, in order, until the room or the time is used up. A lost answer or a refusal
 * ends the pass: whatever caused it would hit the next decision too. The minute clock calls it again.
 */
export async function carryOut(ctx: OpContext, budgetMs = CAPACITY.agents.passMs) {
	// The request leaves after its mark is committed.
	if (noWorker() || inTransaction(ctx)) return { started: 0 };
	const until = Date.now() + budgetMs;
	let started = 0;
	while (Date.now() < until) {
		const task = await take(ctx);
		if (!task || !(await ask(ctx, task))) break;
		started++;
	}
	return { started };
}
