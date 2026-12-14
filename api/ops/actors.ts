// I-261: the actor engine (slice 1 of I-258). Every message is a row in actor_message first; a step
// takes one instance's oldest due message under the instance's row lock, runs the pure handler
// (api/actors) and commits, in one transaction, the new state, the messages it sent, its effects
// (rows of the one outbox, I-249) and the record of the step. I-275: that record is a trace record
// (kind step) about its subject, and every message carries the message that caused it and its round
// trip's correlation id (the root message), so trace.of follows a trip across actors. A pass each
// minute (/jobs/actors) delivers what is due within a time budget, then drains the outbox.
import * as z from 'zod';
import {
	actorKind,
	type ActorState,
	decide,
	declarations,
	type Delivery,
	type Effect,
	parseMessage,
	Refused
} from '../actors';
import './billing-actor';
import './brain-actor';
import './rule-evals-actor';
import './timer-actors';
import { advance } from './advance';
import { log } from '../log';
import { tx } from './brain-store';
import { drainJob, enqueue, type Exec, failClosed, keyOf } from './forge-outbox';
import { defineOp, OpError, type OpContext } from './registry';

/** A handler that keeps failing gives up after this many attempts (dead); its instance moves on. */
export const MAX_ATTEMPTS = 5;
/** A failed message is tried again after 30 s, 60 s, 120 s ... up to 15 minutes. */
const backoffS = (attempt: number) => Math.min(30 * 2 ** (attempt - 1), 15 * 60);
/** Instances taken per round of a pass. */
const ROUND = 50;

const known = () => declarations().map((d) => d.kind);

function checked(kind: string, type: string, payload: unknown) {
	try {
		return parseMessage(kind, type, payload);
	} catch (e) {
		if (e instanceof Refused)
			throw new OpError(e.message === 'unknown_actor' ? 404 : 400, e.message);
		throw e;
	}
}

/** Where a message comes from: the message that caused it and its trip's root; none for a root. */
type Cause = { cause: string; correlation: string } | null;

/** Inserts messages; a root message (no cause) is its own correlation. */
async function insertMessages(q: Exec, ms: Delivery[], from: Cause) {
	if (!ms.length) return;
	await q(
		`INSERT INTO actor_message (id, kind, key, type, payload, deliver_at, cause, correlation)
		 SELECT id, kind, key, type, payload, now() + make_interval(secs => delay), $7::uuid,
		        coalesce($8::uuid, id)
		 FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::jsonb[], $6::float8[])
		   AS m(id, kind, key, type, payload, delay)`,
		[
			ms.map(() => crypto.randomUUID()),
			ms.map((m) => m.kind),
			ms.map((m) => m.key),
			ms.map((m) => m.type),
			ms.map((m) => JSON.stringify(m.payload ?? {})),
			ms.map((m) => m.delay_s),
			from?.cause ?? null,
			from?.correlation ?? null
		]
	);
}

/** Puts a message in an instance's inbox: checked against the declaration; delay_s makes it a timer. */
export async function send(
	ctx: OpContext,
	m: { kind: string; key: string; type: string; payload?: unknown; delay_s?: number }
) {
	const payload = checked(m.kind, m.type, m.payload);
	await insertMessages(
		(sql, p) => ctx.db.query(sql, p),
		[{ kind: m.kind, key: m.key, type: m.type, payload, delay_s: m.delay_s ?? 0 }],
		null
	);
}

/** Puts many root messages in their inboxes in one statement, each checked like send's. */
export async function sendMany(
	ctx: OpContext,
	ms: { kind: string; key: string; type: string; payload?: unknown; delay_s?: number }[]
) {
	await insertMessages(
		(sql, p) => ctx.db.query(sql, p),
		ms.map((m) => ({
			kind: m.kind,
			key: m.key,
			type: m.type,
			payload: checked(m.kind, m.type, m.payload),
			delay_s: m.delay_s ?? 0
		})),
		null
	);
}

type Head = {
	id: string;
	seq: number;
	type: string;
	payload: unknown;
	attempts: number;
	cause: string | null;
	correlation: string | null;
};
type Outcome = 'ok' | 'failed' | 'dead' | 'rejected';

/** The answer of the handler, or why there is none: refused at once, or failed (retried). */
function attempt(kind: string, s: ActorState, m: Head) {
	const actor = actorKind(kind)!;
	const n = m.attempts + 1;
	try {
		const payload = parseMessage(kind, m.type, m.payload);
		return {
			outcome: 'ok' as Outcome,
			...decide(actor, s, { type: m.type, payload, attempt: n, seq: m.seq })
		};
	} catch (e) {
		const outcome: Outcome =
			e instanceof Refused ? 'rejected' : n >= MAX_ATTEMPTS ? 'dead' : 'failed';
		return { outcome, error: (e as Error).message.slice(0, 500) };
	}
}

/** What the step record keeps of an effect: its adapter, the outbox key and whether it was queued. */
const effectRecord = (e: Effect, queued: boolean) => ({
	adapter: e.adapter,
	kind: e.write.kind,
	key: keyOf(e.write),
	reply: e.reply ?? null,
	queued
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A step's fields, as its trace record keeps them in data. */
type StepRecord = {
	kind: string;
	key: string;
	message: string;
	type: string;
	attempt: number;
	from: string;
	to: string;
	effects: unknown[];
	sent: unknown[];
	outcome: Outcome;
	error: string | null;
	ms: number;
	/** The message that caused the handled one; null for a root. */
	caused_by: string | null;
	correlation: string;
	/** I-265: what the handler said happened; the record's title. */
	say: string | null;
};

/**
 * I-275: the record of a step, in the one trace: kind step, subject kind:key, caused by the message
 * it handled. A key that is an id (an intent, a post) also makes it a record about that entity.
 */
async function recordStep(q: Exec, s: StepRecord) {
	const id = crypto.randomUUID();
	const { correlation, say, ...data } = s;
	await q(
		`WITH t AS (
		   INSERT INTO trace (id, kind, title, description, outcome, actor, subject, cause, correlation, data)
		   VALUES ($1, 'step', $2, $3, $4, 'engine', $5, $6, $7, $8::jsonb) RETURNING id
		 ) INSERT INTO ref (from_id, rel, to_id) SELECT id, 'about', $9::uuid FROM t WHERE $9::uuid IS NOT NULL`,
		[
			id,
			(say ?? `${s.type}: ${s.from} -> ${s.to}`).slice(0, 200),
			(s.error ?? '').slice(0, 280),
			s.outcome === 'ok' ? 'ok' : 'fail',
			`${s.kind}:${s.key}`.slice(0, 320),
			s.message,
			correlation,
			JSON.stringify(data),
			UUID.test(s.key) ? s.key : null
		]
	);
}

/**
 * Handles one instance's oldest due message, if its lock is free and that message is not waiting
 * out a retry. Says what happened: the outcome, or null when there was nothing to do here.
 */
export async function step(ctx: OpContext, kind: string, key: string): Promise<Outcome | null> {
	const actor = actorKind(kind);
	if (!actor) return null;
	return tx(ctx, async (q) => {
		await q(
			`INSERT INTO actor (kind, key, state, data) VALUES ($1, $2, $3, $4::jsonb)
			 ON CONFLICT (kind, key) DO NOTHING`,
			[kind, key, actor.initial, JSON.stringify(actor.data ?? {})]
		);
		const [row] = await q<{ state: string; data: unknown }>(
			'SELECT state, data FROM actor WHERE kind = $1 AND key = $2 FOR UPDATE SKIP LOCKED',
			[kind, key]
		);
		if (!row) return null;
		const [head] = await q<Head & { waits: boolean }>(
			`SELECT id, seq::float8 AS seq, type, payload, attempts, cause, correlation,
			        coalesce(retry_at > now(), false) AS waits
			 FROM actor_message WHERE kind = $1 AND key = $2 AND handled_at IS NULL AND deliver_at <= now()
			 ORDER BY seq LIMIT 1`,
			[kind, key]
		);
		if (!head || head.waits) return null;
		const t0 = performance.now();
		const trip = { cause: head.id, correlation: head.correlation ?? head.id };
		const r = await failClosed(ctx, attempt(kind, { kind, key, ...row }, head));
		let effects: ReturnType<typeof effectRecord>[] = [];
		if (r.outcome === 'ok') {
			const kept = await enqueue(
				ctx,
				q,
				r.effects!.map((e) => ({
					write: e.write,
					reply: e.reply ? { kind, key, type: e.reply, ...trip } : undefined
				}))
			);
			effects = r.effects!.map((e) =>
				effectRecord(
					e,
					kept.some((k) => k.write === e.write)
				)
			);
			await insertMessages(q, r.send!, trip);
			await q(
				`UPDATE actor SET state = $3, data = $4::jsonb, version = version + 1, updated_at = now()
				 WHERE kind = $1 AND key = $2`,
				[kind, key, r.state, JSON.stringify(r.data ?? {})]
			);
		}
		const n = head.attempts + 1;
		await q(
			`UPDATE actor_message SET attempts = $2, error = $3,
			   handled_at = CASE WHEN $4 THEN NULL ELSE now() END,
			   retry_at = CASE WHEN $4 THEN now() + make_interval(secs => $5) ELSE NULL END
			 WHERE id = $1`,
			[head.id, n, r.error ?? null, r.outcome === 'failed', backoffS(n)]
		);
		const to = r.outcome === 'ok' ? r.state! : row.state;
		await recordStep(q, {
			kind,
			key,
			message: head.id,
			type: head.type,
			attempt: n,
			from: row.state,
			to,
			effects,
			sent: 'send' in r ? r.send! : [],
			outcome: r.outcome,
			error: r.error ?? null,
			ms: Math.round(performance.now() - t0),
			caused_by: head.cause,
			correlation: trip.correlation,
			say: r.outcome === 'ok' ? r.say! : null
		});
		if (r.outcome !== 'ok')
			log('warn', 'actor.step', { kind, key, type: head.type, outcome: r.outcome, error: r.error });
		return r.outcome;
	});
}

/** The instances whose oldest due message may be handled now, oldest first. */
async function dueInstances(
	ctx: OpContext,
	enabled: string[],
	only?: { kind: string; key: string }
) {
	return ctx.db.query<{ kind: string; key: string }>(
		`SELECT kind, key FROM (
		   SELECT DISTINCT ON (kind, key) kind, key, seq, retry_at FROM actor_message
		   WHERE handled_at IS NULL AND deliver_at <= now() AND kind = ANY($1::text[])
		     AND ($3::text IS NULL OR (kind = $3 AND key = $4))
		   ORDER BY kind, key, seq) h
		 WHERE retry_at IS NULL OR retry_at <= now()
		 ORDER BY seq LIMIT $2`,
		[enabled, ROUND, only?.kind ?? null, only?.key ?? null]
	);
}

/**
 * One pass: steps every instance with a due message, round after round, until nothing is due, no
 * instance is free (another pass holds them) or the time budget is spent; then drains the outbox.
 */
export async function run(
	ctx: OpContext,
	opts: { budgetMs: number; only?: { kind: string; key: string } }
) {
	const start = Date.now();
	const counts = { handled: 0, failed: 0 };
	const enabled = known();
	while (Date.now() - start < opts.budgetMs) {
		let moved = false;
		for (const i of await dueInstances(ctx, enabled, opts.only)) {
			if (Date.now() - start >= opts.budgetMs) break;
			const outcome = await step(ctx, i.kind, i.key).catch((e: Error) => {
				log('error', 'actor.step_crashed', { kind: i.kind, key: i.key, error: e });
				return null;
			});
			if (!outcome) continue;
			moved = true;
			if (outcome === 'ok') counts.handled++;
			else counts.failed++;
		}
		if (!moved) break;
	}
	// A delivery that cannot go on never holds back mail or billing.
	const steps = await advance(ctx).catch((error: unknown) => {
		log('error', 'delivery.advance_failed', { error });
		return [];
	});
	return { ...counts, steps, outbox: await drainJob(ctx) };
}

/** An instance as the view and agents read it: state, data, newest steps, what waits in its inbox. */
export async function read(ctx: OpContext, kind: string, key: string) {
	const actor = actorKind(kind);
	if (!actor) throw new OpError(404, 'unknown_actor');
	const [row] = await ctx.db.query<{ state: string; data: unknown; version: number }>(
		'SELECT state, data, version FROM actor WHERE kind = $1 AND key = $2',
		[kind, key]
	);
	type TraceStep = Omit<StepRecord, 'kind' | 'key' | 'caused_by' | 'say'> & { at: string };
	const steps = await ctx.db.query<TraceStep>(
		`SELECT data->>'from' AS "from", data->>'to' AS "to", data->>'type' AS type,
		        (data->>'attempt')::int AS attempt, data->>'outcome' AS outcome, data->>'error' AS error,
		        data->'effects' AS effects, data->'sent' AS sent, (data->>'ms')::int AS ms, at,
		        cause AS message, correlation
		 FROM trace WHERE kind = 'step' AND subject = $1 ORDER BY seq DESC LIMIT 50`,
		[`${kind}:${key}`]
	);
	const waiting = await ctx.db.query(
		`SELECT type, deliver_at, retry_at, attempts, error FROM actor_message
		 WHERE kind = $1 AND key = $2 AND handled_at IS NULL ORDER BY seq LIMIT 50`,
		[kind, key]
	);
	return {
		kind,
		key,
		state: row?.state ?? actor.initial,
		data: row ? row.data : actor.data,
		version: row?.version ?? 0,
		steps,
		waiting
	};
}

const instance = { kind: z.string().min(1).max(100), key: z.string().min(1).max(200) };

export const actorOps = [
	defineOp({
		name: 'actor.kinds',
		kind: 'query',
		description:
			'Every actor kind the engine runs, as plain data (I-261): states, declared transitions, the messages it accepts (JSON Schema) and the adapters its effects go through.',
		input: z.object({}),
		run: async () => declarations()
	}),
	defineOp({
		name: 'actor.get',
		kind: 'query',
		description:
			'One actor instance (I-261): its state and data, its newest 50 steps (from, to, message, effects, outcome, ms) and the messages waiting in its inbox.',
		input: z.object(instance),
		run: (ctx, i) => read(ctx, i.kind, i.key)
	}),
	defineOp({
		name: 'actor.send',
		kind: 'mutation',
		description:
			'Send an actor instance a message (I-261), checked against its declaration; delay_s makes it a timer. Without a delay it is handled at once, as far as its inbox allows. Answers the instance as actor.get.',
		input: z.object({
			...instance,
			type: z.string().min(1).max(100),
			payload: z.unknown().optional(),
			delay_s: z
				.number()
				.min(0)
				.max(30 * 86400)
				.optional()
		}),
		run: async (ctx, i) => {
			await send(ctx, i);
			await run(ctx, { budgetMs: 10_000, only: { kind: i.kind, key: i.key } });
			return read(ctx, i.kind, i.key);
		}
	})
];
