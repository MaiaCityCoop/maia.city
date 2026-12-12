// I-249: every GitHub write live makes goes through here. A write is a row in forge_outbox first,
// keyed so that unsent duplicates merge (the newest wins: one 'maia judge' per commit, one dispatch
// per event and subject). It is sent at once when the budget allows, else by the drain on Neon's
// schedule (/jobs/forge-outbox). The budget stays under GitHub's limits for content-creating
// requests (about 80 a minute, 500 an hour per App), so no loop or burst in live can spend them;
// a refused write (403, 429, a network error) waits with backoff and is sent again, never lost.
// I-250: fires of the cloud worker's scheduled task go through here too, under the task's own
// budget and pause; a write to one service never waits for the other.
// I-261: a row names its adapter (github, claudeTasks), whose budget it spends, and an actor's
// effect names the message its answer comes back as (reply); the actor engine drains it each minute.
// I-262: mail goes through here too (the postmark adapter); a send's answer carries Postmark's id.
// I-264: so do Zernio's writes (a post's publish, read, reschedule, cancel), whose answer is Zernio's
// word on the post, and a post's link to its live URL, a write to our own store.
// I-267: Polar's writes (billing's sync, reconcile, a customer's state, invoices) and the brain's
// upkeep cycle go through here too, each adapter under its own budget, sent with the context.
// I-325: each adapter is one file under api/outbox/ that declares its kinds (key, delivery), budget
// and reach; this engine names none of them, so a new kind touches only its adapter's file.
// I-402: a failure stops only its own write. A throttled service pauses its lane; a refused write
// (a missing permission, a 404 that holds) parks for an hour and the rest goes on; the merge path
// (kinds marked first) is taken before upkeep (api/outbox/failure.ts says which failure is which).
import {
	BUDGET,
	type AdapterName,
	adapterOf,
	FIRST_KINDS,
	failureOf,
	kindSpec,
	OUTBOX,
	outboxAdapter,
	type Write
} from '../outbox';
import { log } from '../log';
import type { OpContext } from './registry';

export type { Write };

export { BUDGET };
type Service = AdapterName;
/** How long a row a drain took stays its own before another drain may take it. */
const LEASE_S = 60;
/** The longest wait before a failed write is tried again. */
const MAX_BACKOFF_S = 15 * 60;
/** I-402: how long a refused write parks before it is tried again (a permission granted meanwhile). */
const PARK_S = 60 * 60;

/** sent: the service has it; queued: it waits in the outbox; none: no forge here (tests, next). */
export type Sent = 'sent' | 'queued' | 'none';

/** Two unsent writes with the same key are one: the newest body wins. */
export const keyOf = (w: Write): string => kindSpec(w.kind).key(w);

type Row = { id: string; kind: Write['kind']; body: Write; attempts: number; seq: number };

const serviceOf = adapterOf;
/** Whether this environment can send to the service at all. */
const reachable = async (s: Service) => (await outboxAdapter(s).reachable?.()) ?? true;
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
 * Records writes in one statement, without sending: unsent duplicates merge (the newest body wins, a
 * reply is kept). Writes to a service this environment cannot reach are left out; says which were kept.
 */
export async function enqueue(
	q: (sql: string, params: unknown[]) => Promise<{ key: string }[]>,
	writes: { write: Write; reply?: Reply }[]
) {
	const can = new Map<Service, boolean>();
	for (const s of new Set(writes.map((w) => serviceOf(w.write.kind))))
		can.set(s, await reachable(s));
	const ws = writes.filter((w) => can.get(serviceOf(w.write.kind)));
	if (!ws.length) return ws;
	const recorded = await q(
		`INSERT INTO forge_outbox (key, kind, adapter, body, reply)
		 SELECT k, kind, adapter, body, reply
		 FROM unnest($1::text[], $2::text[], $3::text[], $4::jsonb[], $5::jsonb[])
		   AS u(k, kind, adapter, body, reply)
		 ON CONFLICT (key) WHERE sent_at IS NULL
		 DO UPDATE SET body = excluded.body, reply = coalesce(excluded.reply, forge_outbox.reply)
		 WHERE forge_outbox.task IS NULL RETURNING key`,
		[
			ws.map((w) => keyOf(w.write)),
			ws.map((w) => w.write.kind),
			ws.map((w) => serviceOf(w.write.kind)),
			ws.map((w) => JSON.stringify(w.write)),
			ws.map((w) => (w.reply ? JSON.stringify(w.reply) : null))
		]
	);
	// A fenced effect was never queued. Actor traces must agree with the database.
	const keys = new Set(recorded.map((r) => r.key));
	return ws.filter((w) => keys.has(keyOf(w.write)));
}

/** Records the write and sends what the budget allows now. */
export async function send(ctx: OpContext, w: Write): Promise<Sent> {
	if (!(await reachable(serviceOf(w.kind)))) return 'none';
	const [row] = await ctx.db.query<{ id: string }>(
		`INSERT INTO forge_outbox (key, kind, adapter, body) VALUES ($1, $2, $3, $4::jsonb)
		 ON CONFLICT (key) WHERE sent_at IS NULL DO UPDATE SET body = excluded.body WHERE forge_outbox.task IS NULL
		 RETURNING id`,
		[keyOf(w), w.kind, serviceOf(w.kind), JSON.stringify(w)]
	);
	if (!row) return 'none';
	await drain(ctx);
	const [after] = await ctx.db.query<{ sent: boolean }>(
		'SELECT sent_at IS NOT NULL AS sent FROM forge_outbox WHERE id = $1',
		[row.id]
	);
	return after?.sent ? 'sent' : 'queued';
}

/**
 * I-252: records many writes in one statement (a healing pass's actions), then sends what the
 * budget allows. Says how many were recorded; none where the service cannot be reached.
 */
export async function sendAll(ctx: OpContext, writes: Write[]): Promise<number> {
	const ws = await enqueue(
		(sql, params) => ctx.db.query(sql, params),
		writes.map((write) => ({ write }))
	);
	if (ws.length) await drain(ctx);
	return ws.length;
}

/**
 * How many more sends a service's budget allows right now: none while its last refusal (403, 429)
 * still waits out its backoff, so a burst of new writes never asks a service that said slow down.
 */
async function room(ctx: OpContext, s: Service): Promise<number> {
	const [n] = await ctx.db.query<{ minute: number; hour: number; throttled: boolean }>(
		`SELECT count(*) FILTER (WHERE sent_at > now() - interval '1 minute')::int AS minute,
		        count(*) FILTER (WHERE sent_at > now() - interval '1 hour')::int AS hour,
		        bool_or(sent_at IS NULL AND parked_at IS NULL AND not_before > now()
		                AND error ~ ': (403|429)') AS throttled
		 FROM forge_outbox
		 WHERE adapter = $1 AND (sent_at IS NULL OR sent_at > now() - interval '1 hour')`,
		[s]
	);
	if (n?.throttled) return 0;
	const a = outboxAdapter(s);
	const { perMinute, perHour } = await budgetOf(s);
	const total = Math.min(perMinute - n!.minute, perHour - n!.hour);
	// I-287: an adapter with targets (worker tasks) also stays within what they have left, together.
	const tasks = a.room ? [...(await a.room(ctx)).values()] : [total];
	return Math.max(
		0,
		Math.min(
			total,
			tasks.reduce((a, b) => a + b, 0)
		)
	);
}

/** A refused or failed send is tried again after 30 s, 60 s, 120 s ... up to 15 minutes. */
const backoffS = (attempts: number) => Math.min(30 * 2 ** (attempts - 1), MAX_BACKOFF_S);

/** Sends one write through its kind's delivery. */
const deliver = (ctx: OpContext, row: Row, left: Map<string, number>): Promise<unknown> =>
	kindSpec(row.kind).deliver(ctx, row.body, left, row.id);

type Failed = { id: string; error: string; wait: number; park?: true };
/** A sent row with what its service answered, as the reply carries it (an object, or nothing). */
type Delivered = Row & { result: Record<string, unknown> | null; task?: string };
const answerOf = (r: unknown) =>
	r && typeof r === 'object' && !Array.isArray(r) ? (r as Record<string, unknown>) : null;

/**
 * Sends the taken rows one by one. When the service says slow down, the rest of the batch waits too
 * instead of asking again at once; a refused row parks and the next is sent (I-402).
 */
async function deliverAll(ctx: OpContext, rows: Row[], left: Map<string, number>) {
	const sent: Delivered[] = [];
	const failed: Failed[] = [];
	for (const [i, row] of rows.entries()) {
		let result: unknown = null;
		const failure = await deliver(ctx, row, left).then(
			(r) => {
				result = r;
				return null;
			},
			(e: Error) => e
		);
		if (!failure) {
			const answer = answerOf(result);
			sent.push({ ...row, result: answer, task: answer?.task as string | undefined });
			continue;
		}
		const failed_as = failureOf(failure, row.attempts + 1);
		log('warn', 'forge.write_refused', { key: keyOf(row.body), error: failure, failed_as });
		const error = failure.message.slice(0, 500);
		if (failed_as === 'unconfirmed') {
			failed.push({ id: row.id, error, wait: 0 });
			continue;
		}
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
 * count. An unconfirmed reservation already owns its key and budget. Never reset its hold.
 */
async function record(ctx: OpContext, sent: Delivered[], failed: Failed[]) {
	if (sent.length)
		await ctx.db.query(
			`WITH done AS (
			   UPDATE forge_outbox o SET sent_at = now(), error = NULL, parked_at = NULL, task = s.task
			   FROM unnest($1::uuid[], $2::jsonb[], $3::jsonb[], $4::text[]) AS s(id, body, result, task)
			   WHERE o.id = s.id AND o.body = s.body
			   RETURNING o.key, o.reply, s.result)
			 INSERT INTO actor_message (id, kind, key, type, payload, cause, correlation)
			 SELECT r.id, reply->>'kind', reply->>'key', reply->>'type',
			        coalesce(result, '{}'::jsonb) || jsonb_build_object('ok', true, 'effect', key),
			        (reply->>'cause')::uuid, coalesce((reply->>'correlation')::uuid, r.id)
			 FROM done CROSS JOIN LATERAL (SELECT gen_random_uuid() AS id) r WHERE reply IS NOT NULL`,
			[
				sent.map((r) => r.id),
				sent.map((r) => JSON.stringify(r.body)),
				sent.map((r) => (r.result ? JSON.stringify(r.result) : null)),
				sent.map((r) => r.task ?? null)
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
			 WHERE o.id = f.id AND o.sent_at IS NULL AND o.task IS NULL`,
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
				`UPDATE forge_outbox SET not_before = now() + make_interval(secs => $2)
				 WHERE id IN (SELECT id FROM forge_outbox
				              WHERE sent_at IS NULL AND task IS NULL AND not_before <= now() AND adapter = $3
				              ORDER BY kind = ANY($4::text[]) DESC, seq LIMIT $1 FOR UPDATE SKIP LOCKED)
				 RETURNING id, kind, body, attempts, seq::float8 AS seq`,
				[n, LEASE_S, s, FIRST_KINDS]
			)
		: [];
	// RETURNING keeps no order: as they were taken, the merge path first, then oldest first.
	const first = (r: Row) => (FIRST_KINDS.includes(r.kind) ? 0 : 1);
	rows.sort((a, b) => first(a) - first(b) || a.seq - b.seq);
	const a = outboxAdapter(s);
	const left = a.room && rows.length ? await a.room(ctx) : new Map<string, number>();
	const done = await deliverAll(ctx, rows, left);
	await record(ctx, done.sent, done.failed);
	return done;
}

/**
 * Sends due writes, each service under its own budget (GitHub's, the task's, Postmark's); up to max
 * each. Each row is taken under a short lease, so two drains never send the same row. Says what it
 * did and what waits.
 */
export async function drain(ctx: OpContext, max = 20) {
	const done = { sent: 0, failed: 0 };
	for (const s of Object.keys(OUTBOX) as Service[]) {
		if (!(await reachable(s))) continue;
		const a = outboxAdapter(s);
		const r = await drainService(ctx, s, max);
		await a.sent?.(ctx, r.sent);
		done.sent += r.sent.length;
		done.failed += r.failed.length;
	}
	const [left] = await ctx.db.query<{ n: number }>(
		'SELECT count(*)::int AS n FROM forge_outbox WHERE sent_at IS NULL'
	);
	return { ...done, pending: left!.n };
}

/** The drain of the engine's pass on Neon's schedule: sends what waits, forgets sent rows after a day. */
export async function drainJob(ctx: OpContext) {
	const done = await drain(ctx, BUDGET.perMinute);
	await ctx.db.query(`DELETE FROM forge_outbox WHERE sent_at < now() - interval '1 day'`);
	return done;
}
