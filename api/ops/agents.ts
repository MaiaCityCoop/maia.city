// I-459: the agents an intent can be given to, like A2A's agent card: a name, what it is, how it is
// reached, how much at once and whether it is there now. A new kind is one row in AGENTS and one
// adapter here; delegating, the states, the board and the answers stay as they are.
//
// An outside A2A agent would be such a row. Its adapter would map: start to SendMessage with the
// intent's brief, the task id here to A2A's taskId, TaskStatusUpdateEvent to claim, question and
// READY, and tell to a message on the same task. The state words are A2A's already (api/shared). Live
// speaks no A2A itself and opens no door for it.
import * as z from 'zod';
import { askForWorker, readyPlaces, type Asked } from '../cloud-tasks';
import { config } from '../config';
import { post } from './letters';
import { offsetOf, paged, PAGING } from './page';
import { defineOp, OpError, type OpContext } from './registry';
import { brakeNow } from './start-brake';
import { roomNow } from './start-room';
import { SHORT_SESSION, tasksOf } from './tasks';
import { taskState, underWay } from '../shared';

/** A task being handed over. session: who has it, once that is known. */
export type Handed = {
	id: string;
	intent: string;
	name: string;
	place?: string;
	session?: string;
	/** I-462: the exact commit to review. Without it the session builds. */
	review?: string;
};

export type AgentAdapter = {
	/** Asks for one new session, once. */
	start: (task: Handed) => Promise<Asked>;
	/** Leaves the session that has the task a message for its next call. */
	tell: (ctx: OpContext, task: Handed, words: string) => Promise<unknown>;
};

const tell: AgentAdapter['tell'] = async (ctx, task, words) =>
	task.session ? post(ctx, task.intent, task.session, words) : null;

const CLOUD_WORKER = 'cloud-worker';

const cloudWorker: AgentAdapter = {
	start: ({ id, intent, name, place, review }) =>
		askForWorker(
			place ?? '',
			review
				? `Review intent ${name} (${intent}) at ${review}. Task ${id}. Follow "Reviewer" in cloud/worker.md on origin/main.`
				: `Start intent ${name} (${intent}). Task ${id}. Follow "Cloud worker" in cloud/worker.md on origin/main.`
		),
	tell
};

/** It runs already or it does not. Live cannot wake it. */
const session: AgentAdapter = {
	start: async () => ({ outcome: 'refused', status: 400 }),
	tell
};

export const adapterOf = (agent: string) => (agent === CLOUD_WORKER ? cloudWorker : session);

type Card = {
	name: string;
	what: string;
	/** starts: live starts it. listens: it already runs and reads its messages. */
	reached: 'starts' | 'listens';
	at_once: number | null;
	busy: number;
	available: boolean;
	reason: string | null;
	you?: true;
};
export type Agent = Card & { adapter: AgentAdapter; session?: string };

/** Why live cannot start a worker from here, or null. Only live ever can. */
export const noWorker = () =>
	!config.agents.start
		? 'only live starts a cloud worker'
		: readyPlaces().length
			? null
			: 'this environment has no token for a cloud worker';

async function cloudWorkerCard(ctx: OpContext): Promise<Agent> {
	const missing = noWorker();
	const [tasks, room, brake] = await Promise.all([tasksOf(ctx), roomNow(ctx), brakeNow(ctx)]);
	const left = room.reduce((n, p) => n + p.left, 0);
	return {
		name: CLOUD_WORKER,
		what: 'A new Claude session in the cloud. It builds one intent, opens its PR and stops.',
		reached: 'starts',
		at_once: null,
		busy: tasks.filter((t) => t.kind === 'start' && underWay(taskState(t))).length,
		available: !missing,
		reason:
			missing ??
			(brake?.on
				? `${brake.title}. New ones wait`
				: left
					? null
					: 'the hour is used up; new ones start in order as soon as there is room'),
		adapter: cloudWorker
	};
}

const anyClaude: Agent = {
	name: 'claude',
	what: 'Any Claude session a person starts. Live only notes it and tells nobody.',
	reached: 'listens',
	at_once: null,
	busy: 0,
	available: true,
	reason: null,
	adapter: session
};

/** A session is heard from lately when it called within the hour. */
const LATELY_MS = 60 * 60_000;
const KNOWN_DAYS = 3;

type Heard = {
	session: string;
	short: string;
	agent: string;
	actor: string | null;
	heard: string;
	holds: string | null;
};

// A claim is renewed for ten minutes by every call, so its end says when the session last called.
// Workers and avenMAIA's own turns are no one to hand work to.
const HEARD = `SELECT s.session, ${SHORT_SESSION('s.session')} AS short, max(s.agent) AS agent, max(s.actor) AS actor, max(s.at) AS heard,
 string_agg(DISTINCT s.holds, ', ') AS holds FROM (
  SELECT c.holder AS session, c.agent, c.actor, 'I-' || i.seq AS holds,
   greatest(c.claimed_at, least(c.expires_at - interval '10 minutes', now())) AS at
  FROM claim c JOIN intent i ON i.id = c.intent_id WHERE c.holder IS NOT NULL AND c.agent IS NOT NULL
  UNION ALL SELECT t.session, t.agent, t.actor, NULL, t.at FROM trace t
  WHERE t.session IS NOT NULL AND t.agent IS NOT NULL
 ) s WHERE s.at > now() - make_interval(days => ${KNOWN_DAYS}) AND s.agent <> 'avenMAIA'
 AND NOT EXISTS (SELECT 1 FROM forge_outbox o WHERE o.kind IN ('start', 'review') AND
  (o.body->>'session' = s.session OR coalesce(o.body->'sessions', '[]') ? s.session))
 AND ($1::text IS NULL OR starts_with(s.session, $1))
 GROUP BY s.session ORDER BY heard DESC LIMIT $2 OFFSET $3`;

function sessionCard(ctx: OpContext, h: Heard): Agent {
	const at = new Date(h.heard);
	const available = Date.now() - at.getTime() < LATELY_MS;
	return {
		name: `session:${h.short}`,
		what: `${h.agent} session of ${h.actor ?? 'nobody named'}${h.holds ? `, holds ${h.holds}` : ''}`,
		reached: 'listens',
		at_once: null,
		busy: 0,
		available,
		reason: available ? null : `last heard ${at.toISOString()}; it may not run any more`,
		...(ctx.user.session === h.session && { you: true as const }),
		adapter: session,
		session: h.session
	};
}

async function sessions(ctx: OpContext, prefix: string | null, limit = 2, offset = 0) {
	const heard = await ctx.db.query<Heard>(HEARD, [prefix, limit, offset]);
	return heard.map((h) => sessionCard(ctx, h));
}

/** The agent a person named, or a refusal that says where the names are. */
export async function agentNamed(ctx: OpContext, name: string): Promise<Agent> {
	if (name === anyClaude.name) return anyClaude;
	if (name === CLOUD_WORKER) return cloudWorkerCard(ctx);
	const prefix = /^session:([\w.:-]{4,200})$/.exec(name)?.[1];
	const found = prefix ? await sessions(ctx, prefix) : [];
	if (found.length === 1) return found[0]!;
	if (found.length)
		throw new OpError(400, `unknown_agent: more than one session starts with "${prefix}"`);
	throw new OpError(
		404,
		`unknown_agent: live has not heard of "${name}" in the last ${KNOWN_DAYS} days; agent.list names everyone`
	);
}

export const agentOps = [
	defineOp({
		name: 'agent.list',
		kind: 'query',
		description:
			'Who an intent can be given to with intent.delegate (I-459): each agent by name, what it is, how it is reached (starts: live starts it; listens: it must already run and reads its messages with its next call), how many at once, and whether it is available now with the reason if not. Sessions live heard from in the last three days are listed, you marks your own.' +
			PAGING(20),
		input: z.object(paged(20, 100)),
		run: async (ctx, { limit, cursor }) =>
			[
				await cloudWorkerCard(ctx),
				anyClaude,
				...(await sessions(ctx, null, limit, offsetOf(cursor)))
			].map(({ adapter: _adapter, session: _session, ...card }) => card)
	})
];
