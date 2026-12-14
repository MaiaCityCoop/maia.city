// I-459: which sessions live started, and what they may not do. Live knows one by the task it
// claimed: every session ever bound to a task stays a worker. It knows no more than the session.
import { CAPACITY } from '../capacity';
import { isAgent } from '../access';
import { agentLabel, asking, WAITING } from '../shared';
import { holderOf, lockIntent } from './intent-edit';
import { post } from './letters';
import { OpError, type OpContext } from './registry';
import { activeTask } from './tasks';
import { appendTrace } from './trace';

/** Every session a task was ever bound to; the last one has it. */
const BOUND = (session: string) =>
	`(body->>'session' = ${session} OR coalesce(body->'sessions', '[]') ? ${session})`;

/** What a session live started never does. */
export async function refuseWorker(ctx: OpContext, why: string) {
	if (!ctx.user.session) return;
	const [worker] = await ctx.db.query(
		`SELECT 1 FROM forge_outbox WHERE kind IN ('start', 'review') AND ${BOUND('$1')} LIMIT 1`,
		[ctx.user.session]
	);
	if (worker) throw new OpError(403, `worker: a cloud worker never ${why}`);
}

/** Live cannot hold an agent to anything without the session that signs its calls. */
export function needSession(ctx: OpContext) {
	if (isAgent(ctx.user) && !ctx.user.session)
		throw new OpError(403, 'no_session: connect through the MCP, so live can tell who is calling');
}

/**
 * I-462: whose word a decision is. A person's own, or one a person writes to avenMAIA in this very
 * turn (api/principal.ts, asMaia). Any other agent speaks for itself, whoever's account it uses.
 */
export const isPersonsWord = ({ user }: OpContext) => !isAgent(user) || user.words !== undefined;

/** The same, where it undoes a person's no: what they wrote to her must name the intent. */
export const personNames = (ctx: OpContext, intent: string) =>
	!isAgent(ctx.user) || new RegExp(`\\b${intent}\\b`, 'i').test(ctx.user.words ?? '');

/**
 * Who may hand work on: a person, and an agent live does not take for a worker. While a started
 * worker has not claimed its task, a session live never heard from before the ask may be it. Known
 * limit: a worker that opens a fresh connection after claiming is a new session to live, and passes.
 */
export async function refuseDelegating(ctx: OpContext) {
	if (!isAgent(ctx.user)) return;
	needSession(ctx);
	await refuseWorker(ctx, 'delegates');
	if (ctx.user.words !== undefined) return;
	const [awaited] = await ctx.db.query(
		`SELECT 1 FROM forge_outbox o WHERE o.kind IN ('start', 'review') AND o.body->>'session' IS NULL AND o.parked_at IS NOT NULL
		 AND coalesce(o.error, '') NOT LIKE 'refused%' AND o.parked_at > now() - make_interval(mins => $2)
		 AND NOT EXISTS (SELECT 1 FROM trace t WHERE t.session = $1 AND t.at <= o.parked_at) LIMIT 1`,
		[ctx.user.session, CAPACITY.agents.awaitedMinutes]
	);
	if (awaited)
		throw new OpError(
			403,
			'maybe_worker: a cloud worker was started and has not claimed its task, and live never heard from this session before. Delegate on the board, or once the worker has claimed'
		);
}

/**
 * Whether this session may claim the intent: while an agent has it, only that agent. A worker shows
 * the task its start text named. Another session that shows it takes over openly: it is traced, the
 * earlier one is told, and both stay known as workers.
 */
export async function acceptTask(t: OpContext, id: string, shown?: string) {
	if (shown) needSession(t);
	await lockIntent(t, id);
	const task = await activeTask(t, id);
	if (shown && shown !== task?.id)
		throw new OpError(403, 'task_over: this task was withdrawn or replaced. Stop here');
	if (!task) return null;
	const me = holderOf(t);
	// A task nobody started has no session. Whoever shows it now read its id somewhere.
	if (shown && (task.error === WAITING || asking(task)))
		throw new OpError(
			403,
			'not_started: live has not started this task yet. Call again in a minute'
		);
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
	const [held] = await t.db.query(
		'SELECT 1 FROM claim WHERE intent_id = $1 AND holder IS NOT NULL AND expires_at > clock_timestamp()',
		[id]
	);
	if (held) throw new OpError(403, 'claimed');
	if (task.error === WAITING)
		throw new OpError(403, 'not_started: live has asked for no worker yet, so nobody can be it');
	await t.db.query(
		`UPDATE forge_outbox SET body = body || jsonb_build_object('session', $2::text,
		  'sessions', coalesce(body->'sessions', '[]') || to_jsonb($2::text)) WHERE id = $1`,
		[task.id, me]
	);
	if (row?.session) {
		await appendTrace(t, {
			about: [id],
			kind: 'note',
			title: 'Another session took over this task',
			description: 'The earlier session let its lease run out. It is told to stop.',
			outcome: 'open',
			correlation: task.id
		});
		await post(
			t,
			id,
			row.session,
			`Another session took over ${task.intent}. Stop working on it and push nothing more.`
		);
	}
	return task;
}
