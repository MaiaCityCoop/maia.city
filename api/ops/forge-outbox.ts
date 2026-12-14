// The adapter registry owns routing and budgets. A drain leases only matching
// writes, with the delivery path first. Unrecognized rows stay for reconciliation.
import {
	BUDGET,
	type AdapterName,
	adapterOf as serviceOf,
	ROUTES,
	VALID_REQUEST,
	PENDING_WRITE,
	FIRST_KINDS,
	COMMITTED_KINDS,
	KEPT_KINDS,
	failureOf,
	kindSpec,
	OUTBOX,
	outboxAdapter,
	type Write
} from '../outbox';
import { log } from '../log';
import { inTransaction } from './tx';
import { OpError, type OpContext } from './registry';
import { appendTrace } from './trace';

export type { Write };

export { BUDGET };
type Service = AdapterName;
/** How long a row a drain took stays its own before another drain may take it. */
const LEASE_S = 60;
/** The longest wait before a failed write is tried again. */
const MAX_BACKOFF_S = 15 * 60;
/** I-402: how long a refused write parks before it is tried again (a permission granted meanwhile). */
const PARK_S = 60 * 60;

/** sent: the service has it; queued: it waits in the outbox; none: not recorded. */
export type Sent = 'sent' | 'queued' | 'none';

/** Merge duplicate writes by key. Requests requiring commit retain their original payload. */
export const keyOf = (w: Write): string => kindSpec(w.kind).key(w);

type Row = {
	id: string;
	kind: Write['kind'];
	body: Write;
	attempts: number;
	seq: number;
};

const routes = JSON.stringify(ROUTES);
// Retired kinds, conflicting envelopes and prior reservations stay pending for reconciliation.
const available = (prefix: '' | 'o.' | 'forge_outbox.' = '') =>
	`${prefix}task IS NULL AND ${prefix}error IS DISTINCT FROM 'stale_before_send' AND coalesce(${prefix}error,'') NOT LIKE 'unconfirmed%'`;
export const AVAILABLE = available();
const LEASE_AVAILABLE = available('o.');
const ELIGIBLE = `${AVAILABLE} AND body->>'kind'=kind AND ($1::jsonb ->> kind)=adapter AND ${VALID_REQUEST}`;
const PENDING_KEY = `ON CONFLICT (key) WHERE ${PENDING_WRITE}`;
const SAME_ROUTE = `${available('forge_outbox.')} AND forge_outbox.adapter=excluded.adapter
 AND forge_outbox.kind=excluded.kind AND forge_outbox.body->>'kind'=excluded.kind
 AND (excluded.kind <> ALL($5::text[]) OR forge_outbox.body=excluded.body)`;
/** Whether this environment can send to the service at all. */
const reachable = async (ctx: OpContext, s: Service) =>
	Object.hasOwn(OUTBOX, s) && ((await outboxAdapter(s).reachable?.(ctx)) ?? true);
async function unreachable(ctx: OpContext, writes: Write[]) {
	const out: Service[] = [];
	for (const s of new Set(writes.map((w) => serviceOf(w.kind))))
		if (!(await reachable(ctx, s))) out.push(s);
	return out;
}

// I-451: only live answers for delivery. There a write nothing can send is an error. Elsewhere
// (tests, next) it is left out.
const refusal = (ctx: OpContext, out: Service[]) =>
	out.length && ctx.env === 'live'
		? new OpError(400, `adapter_unreachable: ${out.join(', ')}`)
		: null;

/**
 * Whether this kind can be sent from here. On live an unreachable service leaves a trace and
 * throws, so call it before opening a transaction that the error would roll back.
 */
export async function canSend(ctx: OpContext, w: Pick<Write, 'kind'>): Promise<boolean> {
	const out = await unreachable(ctx, [w as Write]);
	const error = refusal(ctx, out);
	if (!error) return !out.length;
	log('error', 'outbox.unreachable', { kind: w.kind, error });
	await appendTrace(ctx, {
		about: [],
		kind: 'note',
		outcome: 'fail',
		subject: `outbox:${out[0]}`,
		title: `A ${w.kind} write was refused: live cannot reach ${out[0]}`
	});
	throw error;
}

/** An actor's step whose effects live cannot send fails and waits. Its step record says why. */
export async function failClosed<
	R extends { outcome: string; error?: string; effects?: { write: Write }[] }
>(ctx: OpContext, r: R) {
	const writes = (r.effects ?? []).map((e) => e.write);
	const error = refusal(ctx, await unreachable(ctx, writes));
	return error ? { outcome: 'failed' as const, error: error.message } : r;
}

/** A service's sends per window. */
const budgetOf = async (s: Service) => {
	const b = outboxAdapter(s).budget;
	return typeof b === 'function' ? b() : b;
};

/**
 * Who an effect's answer goes to: an actor instance and the message type it comes back as. I-275:
 * with the message that emitted the effect (cause) and its trip's correlation, so the answer stays
 * on that trip.
 */
export type Reply = {
	kind: string;
	key: string;
	type: string;
	cause?: string;
	correlation?: string;
};

/** A statement, on the pool or inside a transaction (the actor engine commits effects with its step). */
export type Exec = (sql: string, params?: unknown[]) => Promise<unknown>;

/**
 * Records writes in one statement, without sending: compatible unsent duplicates merge (a
 * reply is kept). Writes to a service this environment cannot reach are left out, and an error on
 * live; says which were kept.
 */
export async function enqueue(
	ctx: OpContext,
	q: (sql: string, params: unknown[]) => Promise<{ key: string }[]>,
	writes: { write: Write; reply?: Reply }[]
) {
	const out = await unreachable(
		ctx,
		writes.map((w) => w.write)
	);
	const error = refusal(ctx, out);
	if (error) throw error;
	const ws = writes.filter((w) => !out.includes(serviceOf(w.write.kind)));
	if (!ws.length) return ws;
	const recorded = await q(
		`INSERT INTO forge_outbox (key, kind, adapter, body, reply)
		 SELECT k, kind, adapter, body, reply
		 FROM unnest($1::text[], $2::text[], $3::text[], $4::jsonb[], $6::jsonb[])
		   AS u(k, kind, adapter, body, reply)
		 ${PENDING_KEY}
		 DO UPDATE SET body = excluded.body, reply = coalesce(excluded.reply, forge_outbox.reply)
		 WHERE ${SAME_ROUTE} RETURNING key`,
		[
			ws.map((w) => keyOf(w.write)),
			ws.map((w) => w.write.kind),
			ws.map((w) => serviceOf(w.write.kind)),
			ws.map((w) => JSON.stringify(w.write)),
			COMMITTED_KINDS,
			ws.map((w) => (w.reply ? JSON.stringify(w.reply) : null))
		]
	);
	// A fenced effect was never queued. Actor traces must agree with the database.
	const keys = new Set(recorded.map((r) => r.key));
	return ws.filter((w) => keys.has(keyOf(w.write)));
}

/** Queue under the caller's claim. Commit the request before external PR delivery. */
export async function queue(ctx: OpContext, w: Write): Promise<string | null> {
	if (!(await canSend(ctx, w))) return null;
	const [row] = await ctx.db.query<{ id: string }>(
		`INSERT INTO forge_outbox (key, kind, adapter, body) VALUES ($1, $2, $3, $4::jsonb)
		 ${PENDING_KEY} DO UPDATE SET body = excluded.body WHERE ${SAME_ROUTE}
		 RETURNING id`,
		[keyOf(w), w.kind, serviceOf(w.kind), JSON.stringify(w), COMMITTED_KINDS]
	);
	return row?.id ?? null;
}
export async function flush(ctx: OpContext, id: string | null): Promise<Sent> {
	if (!id) return 'none';
	await drain(ctx);
	const [after] = await ctx.db.query<{ sent: boolean }>(
		"SELECT sent_at IS NOT NULL AS sent FROM forge_outbox WHERE id = $1 AND error IS DISTINCT FROM 'stale_before_send'",
		[id]
	);
	return !after ? 'none' : after.sent ? 'sent' : 'queued';
}

export async function send(ctx: OpContext, w: Write): Promise<Sent> {
	return flush(ctx, await queue(ctx, w));
}

/**
 * How many more sends a service's budget allows right now: none while its last refusal (403, 429)
 * still waits out its backoff, so a burst of new writes never asks a service that said slow down.
 */
async function room(ctx: OpContext, s: Service): Promise<number> {
	const [n] = await ctx.db.query<{
		minute: number;
		hour: number;
		throttled: boolean;
	}>(
		`SELECT count(*) FILTER (WHERE sent_at > now() - interval '1 minute')::int AS minute,
		        count(*) FILTER (WHERE sent_at > now() - interval '1 hour')::int AS hour,
		        bool_or(sent_at IS NULL AND parked_at IS NULL AND not_before > now()
		                AND error ~ ': (403|429)') AS throttled
		 FROM forge_outbox
		 WHERE adapter = $2 AND ((sent_at IS NULL AND ${ELIGIBLE}) OR sent_at > now() - interval '1 hour')`,
		[routes, s]
	);
	if (n?.throttled) return 0;
	const { perMinute, perHour } = await budgetOf(s);
	return Math.max(0, Math.min(perMinute - n!.minute, perHour - n!.hour));
}

const backoffS = (attempts: number) => Math.min(30 * 2 ** (attempts - 1), MAX_BACKOFF_S);

type Failed = { id: string; error: string; wait: number; park?: true };
/** A sent row with what its service answered, as the reply carries it (an object, or nothing). */
type Delivered = Row & { result: Record<string, unknown> | null };
const answerOf = (r: unknown) =>
	r && typeof r === 'object' && !Array.isArray(r) ? (r as Record<string, unknown>) : null;

/**
 * Sends the taken rows one by one. When the service says slow down, the rest of the batch waits too
 * instead of asking again at once; a refused row parks and the next is sent (I-402).
 */
async function deliverAll(ctx: OpContext, rows: Row[]) {
	const sent: Delivered[] = [];
	const failed: Failed[] = [];
	for (const [i, row] of rows.entries()) {
		let result: unknown = null;
		const failure = await kindSpec(row.kind)
			.deliver(ctx, row.body, row.id)
			.then(
				(r) => {
					result = r;
					return null;
				},
				(e: Error) => e
			);
		if (!failure) {
			sent.push({ ...row, result: answerOf(result) });
			continue;
		}
		const failed_as = failureOf(failure, row.attempts + 1);
		log('warn', 'forge.write_refused', {
			key: keyOf(row.body),
			error: failure,
			failed_as
		});
		const error = failure.message.slice(0, 500);
		if (failed_as === 'refused') {
			failed.push({ id: row.id, error, wait: PARK_S, park: true });
			continue;
		}
		failed.push({ id: row.id, error, wait: backoffS(row.attempts + 1) });
		if (failed_as !== 'throttled') continue;
		const rest = rows.slice(i + 1);
		failed.push(
			...rest.map((r) => ({
				id: r.id,
				error: 'waits: the service said slow down',
				wait: backoffS(1)
			}))
		);
		break;
	}
	return { sent, failed };
}

/**
 * What a drain did, in two statements. A sent row whose body changed on the way (a newer write
 * merged in) stays unsent: it goes next. A sent row an actor is waiting on answers it with a message
 * (I-261). A failed row waits its backoff; one that only waited behind a refusal keeps its attempt
 * count.
 */
async function record(ctx: OpContext, sent: Delivered[], failed: Failed[]) {
	if (sent.length)
		await ctx.db.query(
			`WITH done AS (
			   UPDATE forge_outbox o SET sent_at = now(), error = NULL, parked_at = NULL
			   FROM unnest($1::uuid[], $2::jsonb[], $3::jsonb[]) AS s(id, body, result)
			   WHERE o.id = s.id AND o.body = s.body AND o.sent_at IS NULL
 AND o.task IS NULL AND o.error IS DISTINCT FROM 'stale_before_send'
			   RETURNING o.key, o.reply, s.result)
			 INSERT INTO actor_message (id, kind, key, type, payload, cause, correlation)
			 SELECT r.id, reply->>'kind', reply->>'key', reply->>'type',
			        coalesce(result, '{}'::jsonb) || jsonb_build_object('ok', true, 'effect', key),
			        (reply->>'cause')::uuid, coalesce((reply->>'correlation')::uuid, r.id)
			 FROM done CROSS JOIN LATERAL (SELECT gen_random_uuid() AS id) r WHERE reply IS NOT NULL`,
			[
				sent.map((r) => r.id),
				sent.map((r) => JSON.stringify(r.body)),
				sent.map((r) => (r.result ? JSON.stringify(r.result) : null))
			]
		);
	if (failed.length)
		await ctx.db.query(
			`UPDATE forge_outbox o
			 SET attempts = o.attempts + CASE WHEN f.error LIKE 'waits:%' THEN 0 ELSE 1 END,
			     error = CASE WHEN f.error LIKE 'waits:%' THEN o.error ELSE f.error END,
			     not_before = now() + make_interval(secs => f.wait),
			     parked_at = CASE WHEN f.park THEN now()
			                      WHEN f.error LIKE 'waits:%' THEN o.parked_at END
			 FROM unnest($1::uuid[], $2::text[], $3::int[], $4::bool[]) AS f(id, error, wait, park)
			 WHERE o.id = f.id AND o.sent_at IS NULL AND ${LEASE_AVAILABLE}`,
			[
				failed.map((f) => f.id),
				failed.map((f) => f.error),
				failed.map((f) => f.wait),
				failed.map((f) => !!f.park)
			]
		);
}

/**
 * Sends one service's due writes, the merge path first (I-402) and then oldest first, as far as its
 * budget allows; up to max.
 */
async function drainService(ctx: OpContext, s: Service, max: number) {
	const n = Math.min(max, await room(ctx, s));
	const rows = n
		? await ctx.db.query<Row>(
				`UPDATE forge_outbox SET not_before = now() + make_interval(secs => $3)
				 WHERE id IN (SELECT id FROM forge_outbox
				              WHERE sent_at IS NULL AND ${ELIGIBLE} AND not_before <= now() AND adapter = $4
 AND kind <> ALL($6::text[])
				              ORDER BY kind = ANY($5::text[]) DESC, seq LIMIT $2 FOR UPDATE SKIP LOCKED)
				 RETURNING id, kind, body, attempts, seq::float8 AS seq`,
				[routes, n, LEASE_S, s, FIRST_KINDS, inTransaction(ctx) ? COMMITTED_KINDS : []]
			)
		: [];
	// RETURNING keeps no order: as they were taken, the merge path first, then oldest first.
	const first = (r: Row) => (FIRST_KINDS.includes(r.kind) ? 0 : 1);
	rows.sort((a, b) => first(a) - first(b) || a.seq - b.seq);
	const done = await deliverAll(ctx, rows);
	await record(ctx, done.sent, done.failed);
	return done;
}

/**
 * Sends due writes, each service under its own budget; up to max
 * each. Each row is taken under a short lease, so two drains never send the same row. Says what it
 * did and what waits.
 */
export async function drain(ctx: OpContext, max = 20) {
	const done = { sent: 0, failed: 0 };
	for (const s of Object.keys(OUTBOX) as Service[]) {
		if (!(await reachable(ctx, s))) continue;
		const r = await drainService(ctx, s, max);
		done.sent += r.sent.length;
		done.failed += r.failed.length;
	}
	const { pending, reconciliation } = await pendingOutbox(ctx);
	return { ...done, pending, reconciliation };
}

// Keep every unsent write visible. Rows without a valid route cannot be assigned
// to a live adapter, even when the stored adapter name still exists.
export async function pendingOutbox(ctx: OpContext) {
	const rows = await ctx.db.query<{ service: string | null; n: number }>(
		`SELECT CASE WHEN ${ELIGIBLE} THEN adapter END AS service, count(*)::int AS n
 FROM forge_outbox WHERE sent_at IS NULL GROUP BY 1`,
		[routes]
	);
	const waiting = new Map(rows.map(({ service, n }) => [service, n]));
	return {
		pending: rows.reduce((sum, r) => sum + r.n, 0),
		reconciliation: waiting.get(null) ?? 0,
		waiting
	};
}

/** The drain of the engine's pass on Neon's schedule: sends what waits, forgets sent rows after a day. */
export async function drainJob(ctx: OpContext) {
	const done = await drain(ctx, BUDGET.perMinute);
	await ctx.db.query(
		`DELETE FROM forge_outbox WHERE sent_at < now() - interval '1 day' AND kind <> ALL($1::text[])`,
		[KEPT_KINDS]
	);
	return done;
}
