// I-263: the flow view's two reads (slice 3 of I-258). Both are drawn from what runs: the actor
// declarations the engine executes (api/actors) and the one trace it writes (I-275), plus the actor
// rows and the inbox for where things stand now. actor.flows answers one lane per declared kind with
// numbers per state and per transition; actor.route answers one subject's route across actors,
// followed by correlation, and the messages that still wait, with why.
import * as z from 'zod';
import { ADAPTERS, actorKind, declarations } from '../actors';
import { outboxAdapter } from '../outbox';
import { pageOf, paged, PAGING } from './page';
import { defineOp, OpError, type OpContext } from './registry';

/** How many of a lane's newest subjects it offers to pick from. */
const SUBJECTS = 10;
/** The most steps a route answers: its newest. */
const ROUTE_STEPS = 200;

const later = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);

type StepCount = {
	kind: string;
	from: string;
	to: string;
	ok: boolean;
	n: number;
	last: string;
};
type StateCount = { kind: string; state: string | null; n: number };
type Subject = {
	kind: string;
	key: string;
	state: string;
	updated_at: string;
	label: string | null;
};

/** Everything the lanes of these kinds count, in four queries whatever the number of kinds. */
async function counts(ctx: OpContext, kinds: string[]) {
	const [steps, instances, waiting, subjects] = await Promise.all([
		ctx.db.query<StepCount>(
			`SELECT data->>'kind' AS kind, data->>'from' AS "from", data->>'to' AS "to",
			        data->>'outcome' = 'ok' AS ok, count(*)::int AS n, max(at) AS last
			 FROM trace WHERE kind = 'step' AND data->>'kind' = ANY($1::text[])
			 GROUP BY 1, 2, 3, 4`,
			[kinds]
		),
		ctx.db.query<StateCount>(
			`SELECT kind, state, count(*)::int AS n FROM actor WHERE kind = ANY($1::text[])
			 GROUP BY kind, state`,
			[kinds]
		),
		ctx.db.query<StateCount>(
			`SELECT m.kind, a.state, count(*)::int AS n
			 FROM actor_message m LEFT JOIN actor a ON a.kind = m.kind AND a.key = m.key
			 WHERE m.handled_at IS NULL AND m.kind = ANY($1::text[])
			 GROUP BY m.kind, a.state`,
			[kinds]
		),
		// A post's label identifies its platform and story. Other subjects keep their key.
		ctx.db.query<Subject>(
			`SELECT kind, key, state, updated_at,
			        CASE kind
			          WHEN 'post' THEN (SELECT p.platform || ': ' || st.title
			                            FROM content_post p JOIN content_story st ON st.id = p.story_id
			                            WHERE p.id::text = s.key)
			        END AS label
			 FROM (
			   SELECT kind, key, state, updated_at,
			          row_number() OVER (PARTITION BY kind ORDER BY updated_at DESC, key) AS rn
			   FROM actor WHERE kind = ANY($1::text[])) s
			 WHERE rn <= $2 ORDER BY kind, updated_at DESC, key`,
			[kinds, SUBJECTS]
		)
	]);
	return { steps, instances, waiting, subjects };
}

type Counts = Awaited<ReturnType<typeof counts>>;
type Declaration = ReturnType<typeof declarations>[number];

/** One lane's numbers: per state (instances now, handled, failed, waiting, last) and per edge. */
function numbersOf(d: Declaration, c: Counts) {
	const sum = (rows: StateCount[], state: string) =>
		rows
			.filter((r) => r.kind === d.kind && (r.state ?? d.initial) === state)
			.reduce((n, r) => n + r.n, 0);
	const steps = c.steps.filter((s) => s.kind === d.kind);
	const states = d.states.map((state) => {
		const from = steps.filter((s) => s.from === state);
		const touched = steps.filter((s) => s.from === state || s.to === state);
		return {
			state,
			instances: sum(c.instances, state),
			handled: from.filter((s) => s.ok).reduce((n, s) => n + s.n, 0),
			failed: from.filter((s) => !s.ok).reduce((n, s) => n + s.n, 0),
			waiting: sum(c.waiting, state),
			last: touched.map((s) => s.last).reduce(later, null)
		};
	});
	const edges = steps
		.filter((s) => s.ok && s.from !== s.to)
		.map((s) => ({ from: s.from, to: s.to, taken: s.n }));
	return { states, edges };
}

/** Every declared kind's lane, one page of them. */
export async function flows(ctx: OpContext, limit: number, cursor?: string) {
	const page = pageOf(
		declarations().sort((a, b) => a.kind.localeCompare(b.kind)),
		limit,
		cursor
	);
	const c = await counts(
		ctx,
		page.map((d) => d.kind)
	);
	return page.map((d) => ({
		kind: d.kind,
		description: d.description,
		initial: d.initial,
		tick: d.tick,
		states: d.states,
		transitions: d.transitions,
		messages: Object.keys(d.messages),
		effects: d.effects,
		story: d.story,
		numbers: numbersOf(d, c),
		subjects: c.subjects
			.filter((s) => s.kind === d.kind)
			.map((s) => ({
				subject: `${s.kind}:${s.key}`,
				key: s.key,
				label: s.label,
				state: s.state,
				at: s.updated_at
			}))
	}));
}

/**
 * I-317: where effects wait. Per adapter: the writes it sends, its budget and the rows still unsent
 * in the outbox; the flow canvas draws it between the operations and the adapters.
 */
export async function outbox(ctx: OpContext) {
	const rows = await ctx.db.query<{ adapter: string; n: number }>(
		`SELECT adapter, count(*)::int AS n FROM forge_outbox WHERE sent_at IS NULL GROUP BY adapter`
	);
	const adapters = await Promise.all(
		(Object.keys(ADAPTERS) as (keyof typeof ADAPTERS)[]).map(async (adapter) => {
			const b = outboxAdapter(adapter).budget;
			const { perMinute, perHour } = typeof b === 'function' ? await b() : b;
			return {
				adapter,
				writes: [...ADAPTERS[adapter]],
				perMinute,
				perHour,
				waiting: rows.find((r) => r.adapter === adapter)?.n ?? 0
			};
		})
	);
	return { waiting: adapters.reduce((n, a) => n + a.waiting, 0), adapters };
}

type RouteStep = {
	subject: string;
	type: string;
	from: string;
	to: string;
	outcome: string;
	error: string | null;
	attempt: number;
	at: string;
	message: string;
	caused_by: string | null;
	correlation: string;
};
type Waiting = {
	subject: string;
	type: string;
	deliver_at: string;
	retry_at: string | null;
	attempts: number;
	error: string | null;
	timer: boolean;
	retry: boolean;
};

/** The round trips a subject ($1) took part in: the correlations of its steps. */
const TRIPS = `SELECT correlation FROM trace
               WHERE kind = 'step' AND subject = $1 AND correlation IS NOT NULL`;

/** Why a message still waits: a timer not yet due, a retry after an error, or due for the next pass. */
const why = (w: Waiting) => (w.retry ? 'retry' : w.timer ? 'timer' : 'due');

/**
 * One subject's route: its steps and every step its round trips caused in other actors (the
 * correlations its steps belong to), oldest first; and what still waits, its own or its trips'.
 */
export async function route(ctx: OpContext, subject: string) {
	const at = subject.indexOf(':');
	const kind = at > 0 ? subject.slice(0, at) : '';
	const key = subject.slice(at + 1);
	const actor = actorKind(kind);
	if (!actor || !key) throw new OpError(404, 'unknown_actor');
	const [row] = await ctx.db.query<{ state: string }>(
		'SELECT state FROM actor WHERE kind = $1 AND key = $2',
		[kind, key]
	);
	const steps = await ctx.db.query<RouteStep>(
		`SELECT subject, data->>'type' AS type, data->>'from' AS "from", data->>'to' AS "to",
		        data->>'outcome' AS outcome, data->>'error' AS error, (data->>'attempt')::int AS attempt,
		        at, cause AS message, data->>'caused_by' AS caused_by, correlation
		 FROM trace
		 WHERE kind = 'step' AND (subject = $1 OR correlation IN (${TRIPS}))
		 ORDER BY seq DESC LIMIT $2`,
		[subject, ROUTE_STEPS]
	);
	const waiting = await ctx.db.query<Waiting>(
		`SELECT kind || ':' || key AS subject, type, deliver_at, retry_at, attempts, error,
		        deliver_at > now() AS timer, coalesce(retry_at > now(), false) AS retry
		 FROM actor_message
		 WHERE handled_at IS NULL
		   AND ((kind = $2 AND key = $3) OR correlation IN (${TRIPS}))
		 ORDER BY seq LIMIT 50`,
		[subject, kind, key]
	);
	return {
		subject,
		state: row?.state ?? actor.initial,
		steps: steps.reverse(),
		waiting: waiting.map((w) => ({
			subject: w.subject,
			type: w.type,
			why: why(w),
			attempts: w.attempts,
			error: w.error,
			deliver_at: w.deliver_at,
			retry_at: w.retry_at
		}))
	};
}

export const actorFlowOps = [
	defineOp({
		name: 'actor.flows',
		kind: 'query',
		description:
			'Every actor flow as the flow view draws it (I-263, I-317): one lane per declared actor kind with its states, transitions, the messages it accepts, its tick (every_s, or null) and the adapters its effects go through; its story (I-369: lanes, steps in time order with what starts each and the states and adapter behind it, loops back; null when the kind tells none); numbers per state from the one trace and the inbox (instances in it now, handled, failed, waiting, last step) and per transition (taken); and its newest subjects, each with a label (platform and title for a post, else null); and the outbox: per adapter the writes it sends, its budget (perMinute, perHour) and the rows still waiting. Flows change in code, never here.' +
			PAGING(50),
		input: z.object(paged(50, 100)),
		run: async (ctx, i) => ({
			flows: await flows(ctx, i.limit, i.cursor),
			outbox: await outbox(ctx)
		})
	}),
	defineOp({
		name: 'actor.route',
		kind: 'query',
		description:
			"One subject's route through the flows (I-263), subject as kind:key: its state, its steps and every step its round trips caused in other actors (followed by correlation, oldest first, the newest 200), and the messages still waiting, each with why: timer (not yet due), retry (after an error) or due (the next pass).",
		input: z.object({ subject: z.string().min(3).max(320) }),
		run: (ctx, i) => route(ctx, i.subject)
	})
];
