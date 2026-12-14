// I-459: one decision hands one intent to one agent. The decision reserves the start in its own
// transaction, marked as asked, and then asks once. Nothing else may ask: no drain, no schedule, no
// webhook. So a lost answer stays a lost answer, and two decisions at one moment make one start.
import * as z from 'zod';
import { HOLDABLE } from '../intent-lifecycle';
import { readyPlaces } from '../cloud-tasks';
import { agentLabel, ASKING, taskState } from '../shared';
import { adapterOf, agentNamed, noWorker, workersNow, type Agent, type Handed } from './agents';
import { assertRevisionEditable } from './delivery';
import { FOR_SESSION } from './letters';
import { editing, holderOf, intentId, intentKey } from './intent-edit';
import { waitsOf, waitText } from './needs';
import { defineOp, OpError, one, type OpContext } from './registry';
import { activeTask, PAGE_SQL, taskOf, TASKS_SQL, taskView } from './tasks';
import { appendTrace } from './trace';
import { CLAIM_LOCK, inTransaction, transaction } from './tx';

type Row = {
	name: string;
	title: string;
	state: string;
	pr: number | null;
	question: string | null;
};

const intentRow = (ctx: OpContext, id: string) =>
	one(
		ctx.db.query<Row>(
			`SELECT 'I-' || seq AS name, title, state, pr_number AS pr, needs_decision AS question
			 FROM intent WHERE id = $1`,
			[id]
		)
	);

const assign = (ctx: OpContext, id: string, to: 'claude' | null) =>
	ctx.db.query(
		`UPDATE intent SET delegate_to = $2, delegated_at = CASE WHEN $2::text IS NULL THEN NULL ELSE now() END,
		 updated_at = now() WHERE id = $1`,
		[id, to]
	);

/** What a session live started never does. Live knows it by the task it claimed. */
export async function refuseWorker(ctx: OpContext, why: string) {
	if (!ctx.user.session) return;
	const [worker] = await ctx.db.query(
		"SELECT 1 FROM forge_outbox WHERE kind = 'start' AND body->>'session' = $1 LIMIT 1",
		[ctx.user.session]
	);
	if (worker) throw new OpError(403, `worker: a cloud worker never ${why}`);
}

/** Refuses while anyone holds it, and clears a lapsed lease, so its old session cannot wake it. */
async function freeClaim(t: OpContext, id: string) {
	const [held] = await t.db.query<{ agent: string | null; actor: string | null }>(
		`WITH lapsed AS (UPDATE claim SET holder = NULL WHERE intent_id = $1 AND expires_at <= clock_timestamp())
		 SELECT agent, actor FROM claim WHERE intent_id = $1 AND holder IS NOT NULL AND expires_at > clock_timestamp()`,
		[id]
	);
	if (held)
		throw new OpError(
			403,
			`claimed: ${held.agent ?? held.actor ?? 'a session'} works on this intent; release it first`
		);
}

/** Why a worker would only find the intent blocked. */
async function refuseUnready(t: OpContext, id: string, row: Row) {
	if (row.pr) throw new OpError(400, `has_pr: PR #${row.pr} already carries this intent`);
	const [revision] = await t.db.query(
		"SELECT 1 FROM delivery.change WHERE intent = $1 AND state <> 'superseded'",
		[id]
	);
	if (revision)
		throw new OpError(400, 'has_revision: a commit of this intent is already submitted');
	const waits = (await waitsOf(t, [id])).get(id) ?? [];
	if (waits.length) throw new OpError(400, `waits: it needs ${waitText(waits)} first`);
	if (row.question)
		throw new OpError(400, `question: it waits for a person's answer: ${row.question}`);
}

/** A free place, decided one delegation at a time. */
async function freePlace(t: OpContext, tried: string[] = []) {
	await t.db.query("SELECT pg_advisory_xact_lock(hashtextextended('agent:cloud-worker', 0))");
	const busy = await workersNow(t);
	const taken = new Set([...busy.map((b) => b.place), ...tried]);
	return { place: readyPlaces().find((p) => !taken.has(p)), busy };
}

async function takePlace(t: OpContext) {
	const { place, busy } = await freePlace(t);
	if (place) return place;
	throw new OpError(
		400,
		`busy: every cloud worker is taken (${busy.map((b) => b.intent).join(', ')}). Nothing was queued: delegate it again when one is done, or withdraw one`
	);
}

type Decision = { intent: z.infer<typeof intentKey>; note?: string };
type Reserved = { task: Handed; agent: Agent; write: { id: string; txid: string } };

/** The reservation, the assignment and their trace, or nothing at all. */
async function reserve(t: OpContext, id: string, agent: Agent, note?: string): Promise<Reserved> {
	const row = await intentRow(t, id);
	if (!HOLDABLE.includes(row.state)) throw new OpError(400, `not_delegable: ${row.state}`);
	await freeClaim(t, id);
	const starts = agent.reached === 'starts';
	if (starts) await refuseUnready(t, id, row);
	const place = starts ? await takePlace(t) : undefined;
	const kind = starts ? 'start' : 'tell';
	const [reserved] = await t.db.query<{ id: string }>(
		`INSERT INTO forge_outbox (key, kind, adapter, body, task, error, sent_at, not_before)
		 SELECT 'agent:' || $1 || '#' || n, $2, 'agents',
		  jsonb_build_object('n', n) || $3::jsonb, $4, $5, CASE WHEN $5::text IS NULL THEN now() END, 'infinity'
		 FROM (SELECT count(*) + 1 AS n FROM forge_outbox WHERE kind IN ('start', 'tell') AND body->>'intent' = $1) c
		 RETURNING id`,
		[
			id,
			kind,
			JSON.stringify({ kind, intent: id, agent: agent.name, note, session: agent.session }),
			place ?? null,
			starts ? ASKING : null
		]
	);
	const task = { id: reserved!.id, intent: id, name: row.name, place, session: agent.session };
	await assign(t, id, 'claude');
	const write = await appendTrace(t, {
		about: [id],
		kind: 'decided',
		title: `Delegated to ${agentLabel(agent.name)}`,
		description: note,
		correlation: task.id
	});
	if (!starts)
		await agent.adapter.tell(
			t,
			task,
			`${row.name} "${row.title}" is delegated to you. Take it with intent.claim { intent: "${row.name}" }: the answer is its brief.${note ? ` Note: ${note}` : ''}`
		);
	return { task, agent, write };
}

/** Writes an outcome on a start still being asked for. False: it was withdrawn meanwhile. */
const settle = async (ctx: OpContext, id: string, SET: string, params: unknown[] = []) =>
	(
		await ctx.db.query(
			`UPDATE forge_outbox SET ${SET} WHERE id = $1 AND error = '${ASKING}' RETURNING id`,
			[id, ...params]
		)
	).length === 1;

const said = (
	ctx: OpContext,
	{ id, intent }: Handed,
	title: string,
	description: string,
	outcome: 'ok' | 'fail' | 'open'
) =>
	appendTrace(ctx, { about: [intent], kind: 'note', title, description, outcome, correlation: id });

/** Asks for the reserved session. Only a clear refusal is asked again, once per other place. */
async function ask(ctx: OpContext, { task, agent }: Reserved) {
	const tried: string[] = [];
	for (let place = task.place; place; ) {
		// Withdrawn since it was reserved: ask nobody.
		if (!(await settle(ctx, task.id, 'attempts = attempts + 1'))) return;
		const asked = await agent.adapter.start({ ...task, place });
		if (asked.outcome === 'unknown') {
			await settle(ctx, task.id, `error = '${ASKING}: no answer', parked_at = now()`);
			await said(
				ctx,
				task,
				'Nobody knows whether a cloud worker started',
				'The task service gave no clear answer. Live does not ask again. Withdraw it to delegate anew.',
				'open'
			);
			return;
		}
		if (asked.outcome === 'started') {
			const kept = await settle(ctx, task.id, 'error = NULL, sent_at = now()');
			const after = kept ? 'Cloud worker started' : 'A cloud worker started after its withdrawal';
			await said(ctx, task, after, `Place ${place} took it.`, kept ? 'ok' : 'open');
			return;
		}
		tried.push(place);
		const { status } = asked;
		place = await transaction(ctx, async (t) => {
			const { place: next } = await freePlace(t, tried);
			if (next) return (await settle(t, task.id, 'task = $2', [next])) ? next : undefined;
			if (await settle(t, task.id, 'error = $2, sent_at = now()', [`refused: ${status}`])) {
				await assign(t, task.intent, null);
				await said(
					t,
					task,
					'No cloud worker started',
					`The start was refused (${status}).`,
					'fail'
				);
			}
			return undefined;
		});
	}
}

async function hand(ctx: OpContext, i: Decision, agent: Agent) {
	// The request leaves after the commit. Inside a caller's transaction there is none yet.
	if (inTransaction(ctx)) throw new OpError(400, 'bad_input: delegate on its own');
	const missing = agent.reached === 'starts' && noWorker();
	if (missing) throw new OpError(400, `no_worker: ${missing}`);
	const done = await editing(ctx, i.intent, async (t, id) => {
		await assertRevisionEditable(t, id);
		const active = await activeTask(t, id);
		if (active && active.agent !== agent.name)
			throw new OpError(
				400,
				`delegated: ${agentLabel(active.agent)} has this intent; withdraw that first (to: null)`
			);
		return { id, reserved: active ? null : await reserve(t, id, agent, i.note) };
	});
	if (done.reserved && agent.reached === 'starts') await ask(ctx, done.reserved);
	const task = taskView(await taskOf(ctx, done.id));
	const again = done.reserved ? '' : 'Already delegated, nothing new was started: ';
	return {
		...(done.reserved?.write ?? { id: done.id, txid: null }),
		task,
		says: `${again}${task?.says ?? 'withdrawn'}${agent.reason && agent.reached === 'listens' ? `. ${agent.reason}` : ''}`
	};
}

/** Only notes that some Claude session a person starts should take it. */
const note = (ctx: OpContext, i: Decision, to: 'claude' | null) =>
	editing(ctx, i.intent, async (t, id) => {
		await assertRevisionEditable(t, id);
		const { state } = await intentRow(t, id);
		if (!HOLDABLE.includes(state)) throw new OpError(400, `not_delegable: ${state}`);
		const active = to && (await activeTask(t, id));
		if (active)
			throw new OpError(
				400,
				`delegated: ${agentLabel(active.agent)} has this intent; withdraw that first (to: null)`
			);
		await assign(t, id, to);
		const write = await appendTrace(t, {
			about: [id],
			kind: 'decided',
			title: to ? `Delegated to ${to}` : 'Delegation withdrawn',
			description: i.note
		});
		const says = to ? 'noted for Claude; a person starts the session' : 'withdrawn';
		return { ...write, task: null, says };
	});

/** Takes a task back, from a session that works on it too. Null: there is none to take back. */
const withdraw = (ctx: OpContext, i: Decision, id: string) =>
	transaction(ctx, async (t) => {
		await t.db.query(`SELECT pg_advisory_xact_lock(${CLAIM_LOCK('$1::uuid::text')})`, [id]);
		const task = await activeTask(t, id);
		if (!task) return null;
		await assertRevisionEditable(t, id);
		const [row] = await t.db.query<{ session: string | null }>(
			`UPDATE forge_outbox SET error = 'withdrawn', parked_at = NULL, sent_at = coalesce(sent_at, now())
			 WHERE id = $1 RETURNING body->>'session' AS session`,
			[task.id]
		);
		const session = row?.session ?? undefined;
		await t.db.query(
			'UPDATE claim SET holder = NULL, expires_at = now() WHERE intent_id = $1 AND holder = $2',
			[id, session ?? '']
		);
		await assign(t, id, null);
		// What it never read is taken back with it. Otherwise it hears of the withdrawal.
		const unread =
			taskState(task) === 'submitted' && session
				? await t.db.query(
						`UPDATE inbox m SET read_at = now() WHERE m.intent_id = $1 AND m.read_at IS NULL
						 AND ${FOR_SESSION('$2')} RETURNING m.id`,
						[id, session]
					)
				: [];
		if (!unread.length)
			await adapterOf(task.agent).tell(
				t,
				{ id: task.id, intent: id, name: task.intent, session },
				`${task.intent} is withdrawn from you. Stop working on it and push nothing more.`
			);
		const write = await appendTrace(t, {
			about: [id],
			kind: 'decided',
			title: 'Delegation withdrawn',
			description: i.note,
			correlation: task.id
		});
		const heard = unread.length
			? '. The session never read it'
			: '. A session that has it hears this with its next call to live and stops; live cannot reach it sooner';
		return { ...write, task: taskView(await taskOf(t, id)), says: `withdrawn${heard}` };
	});

/**
 * Whether this session may claim the intent: while an agent has it, only that agent. A worker live
 * started shows the task its start text named, and live remembers the session from then on.
 */
export async function acceptTask(t: OpContext, id: string, shown?: string) {
	const task = await activeTask(t, id);
	if (shown && shown !== task?.id)
		throw new OpError(403, 'task_over: this task was withdrawn or replaced. Stop here');
	if (!task) return null;
	const me = holderOf(t);
	const [row] = await t.db.query<{ session: string | null }>(
		"SELECT body->>'session' AS session FROM forge_outbox WHERE id = $1",
		[task.id]
	);
	if (row?.session === me) return task;
	if (task.kind !== 'start' || !shown)
		throw new OpError(
			403,
			`delegated: ${agentLabel(task.agent)} has this intent. Withdraw it first with intent.delegate (to: null)`
		);
	await t.db.query(
		"UPDATE forge_outbox SET body = body || jsonb_build_object('session', $2::text) WHERE id = $1",
		[task.id, me]
	);
	return task;
}

export const delegateOps = [
	defineOp({
		name: 'intent.delegate',
		kind: 'mutation',
		description:
			"Give an intent to one agent by its name in agent.list (I-459), or null to withdraw it. 'cloud-worker': live starts one new cloud session for it, now and once; refused when the intent is claimed, has a PR or a submitted commit, waits for another intent or an answer, or every place is taken. 'session:<id>': a session that already runs gets it as a message with its next call to live; live cannot start or wake it. 'claude': only notes it for whichever Claude session a person starts. Delegating again while an agent has it starts nothing. The answer says in says what happened and carries the task in A2A's states.",
		input: z.object({
			intent: intentKey,
			to: z.string().trim().min(1).max(220).nullable(),
			note: z.string().trim().max(280).optional()
		}),
		run: async (ctx, i) => {
			await refuseWorker(ctx, 'delegates');
			if (i.to === null)
				return (await withdraw(ctx, i, await intentId(ctx, i.intent))) ?? note(ctx, i, null);
			return i.to === 'claude' ? note(ctx, i, 'claude') : hand(ctx, i, await agentNamed(ctx, i.to));
		}
	}),
	defineOp({
		name: 'intent.live_tasks',
		kind: 'query',
		description: 'A live subscription to which agent has which intent, for the board.',
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: TASKS_SQL, params: [] })
	}),
	defineOp({
		name: 'intent.live_page',
		kind: 'query',
		description: 'A live subscription to what makes an open intent page read its intent again.',
		input: z.object({ intent: intentKey }),
		run: async (ctx, i) =>
			ctx.live.expose({ sql: PAGE_SQL, params: [await intentId(ctx, i.intent)] })
	})
];
