import * as z from 'zod';
import { HOLDABLE } from '../intent-lifecycle';
import { OpError, type DbContext, type OpContext, one } from './registry';
import { CLAIM_LOCK, inTransaction, transaction } from './tx';

export const TXID = 'pg_current_xact_id()::text AS txid';
export type Write = { id: string; txid: string };
export const title = (max: number) => z.string().trim().min(1).max(max);
/** An intent by its id, or by its short name ("I-12", "12"). */
export const intentKey = z.union([z.uuid(), z.string().regex(/^(I-)?\d+$/i), z.number().int()]);
export async function intentId(ctx: DbContext, key: z.infer<typeof intentKey>): Promise<string> {
	const s = String(key);
	if (z.uuid().safeParse(s).success) return s;
	const row = await one(
		ctx.db.query<{ id: string }>('SELECT id FROM intent WHERE seq = $1', [
			Number(s.replace(/^I-/i, ''))
		])
	);
	return row.id;
}

/**
 * The intent's row, locked. Every change of a delegation takes it first, then the places
 * (api/ops/starts.ts), then the outbox row, so no two of them wait for each other.
 */
export const lockIntent = (t: OpContext, id: string) =>
	t.db.query('SELECT id FROM intent WHERE id = $1 FOR UPDATE', [id]);

/** The rows of several intents, always in the same order, so no two who lock them wait for each other. */
export const lockIntents = (t: Pick<OpContext, 'db'>, ids: string[]) =>
	t.db.query('SELECT id FROM intent WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE', [
		[...new Set(ids)]
	]);

/**
 * I-462: the lock of everyone who can make an approval void: a READY, a verdict, a withdrawal, a later
 * commit. Whoever relies on approvals takes the same rows (lockIntents) and reads the facts after it:
 * admission, staging, the challenge and the signature. So one of the two is first and the other sees
 * it. Once a release is signed, nothing in it can be made void any more until it is live.
 */
export async function lockApproval(t: OpContext, id: string) {
	await lockIntent(t, id);
	const [signed] = await t.db.query(
		`SELECT 1 FROM delivery.release r CROSS JOIN LATERAL jsonb_to_recordset(r.members) AS m(intent uuid)
		 WHERE r.receipt IS NOT NULL AND r.observed IS NULL AND m.intent = $1 LIMIT 1`,
		[id]
	);
	if (signed)
		throw new OpError(
			400,
			'signed: the owner signed the release this intent is in, and it is being installed. Nothing in it changes until it is live. What is missing is a new intent'
		);
}

/** Notes on the intent whether an agent has it. */
export const assign = (ctx: OpContext, id: string, to: 'claude' | null) =>
	ctx.db.query(
		`UPDATE intent SET delegate_to = $2, delegated_at = CASE WHEN $2::text IS NULL THEN NULL ELSE now() END,
		 updated_at = now() WHERE id = $1`,
		[id, to]
	);

/** Links two entities; harmless if the link exists. Returns the txid. */
export async function link(ctx: OpContext, from: string, rel: string, to: string) {
	const [row] = await ctx.db.query<{ txid: string }>(
		`INSERT INTO ref (from_id, rel, to_id, position)
		 VALUES ($1, $2, $3, (SELECT coalesce(max(position), 0) + 1 FROM ref WHERE from_id = $1 AND rel = $2))
		 ON CONFLICT DO NOTHING RETURNING ${TXID}`,
		[from, rel, to]
	);
	if (row) return row.txid;
	const [now] = await ctx.db.query<{ txid: string }>(`SELECT ${TXID}`);
	return now.txid;
}

/** Who holds a claim (I-8): an agent's MCP session, else the account. */
export const holderOf = (ctx: OpContext) => ctx.user.session ?? `user:${ctx.user.id}`;

/** I-8: how long a claim lasts without a heartbeat or an edit by its holder. */
export const LEASE_S = 600;

type Holding = { agent: string | null; actor: string | null; expires_at: string };

/**
 * I-201: one intent, one builder. While another session's lease on an intent runs, nobody else
 * edits it (goal, state, todos, trace, gates): refused with claimed, naming who holds it, so a
 * second session stops before its first edit. Talk to the holder with intent.message. The
 * holder's own edit is a heartbeat: it renews the lease, so the claim lasts the whole build.
 * I-289: it runs inside the edit's transaction, holding each intent's claim lock shared until the
 * edit commits, so no claim lands between the check and the edit; use fenced or editing.
 */
export async function fence(ctx: OpContext, ids: string[]) {
	if (!inTransaction(ctx))
		throw new Error('fence runs inside the transaction of the edit it guards (I-289)');
	if (!ids.length) return;
	await ctx.db.query(
		`SELECT pg_advisory_xact_lock_shared(${CLAIM_LOCK('id')})
		 FROM (SELECT DISTINCT unnest($1::uuid[])::text AS id ORDER BY 1) ids`,
		[ids]
	);
	// Lock and renew the same active set in the order used by keepHeld.
	const [other] = await ctx.db.query<Holding>(
		`/* fence */ WITH held AS MATERIALIZED (
		 SELECT c.intent_id,c.holder,c.agent,c.actor,c.expires_at FROM claim c JOIN intent i ON i.id=c.intent_id
		 WHERE c.intent_id=ANY($1::uuid[]) AND c.holder IS NOT NULL AND c.expires_at>now()
		   AND i.state=ANY($2::text[]) ORDER BY c.intent_id FOR UPDATE OF c
		 ), renewed AS (
		 UPDATE claim c SET expires_at=greatest(c.expires_at,now()+make_interval(secs=>$4))
		 FROM held h WHERE h.intent_id=c.intent_id AND h.holder=$3
		 ) SELECT agent,actor,expires_at FROM held WHERE holder<>$3 LIMIT 1`,
		[ids, HOLDABLE, holderOf(ctx), LEASE_S]
	);
	if (other)
		throw new OpError(
			403,
			`claimed: ${other.agent ?? other.actor ?? 'another session'} builds this intent (lease until ${new Date(other.expires_at).toISOString()}); stop before any edit and leave a message with intent.message instead (I-201)`
		);
}

/** I-289: fn, with the fence's check on these intents, in one transaction. */
export const fenced = <T>(ctx: OpContext, ids: string[], fn: (ctx: OpContext) => Promise<T>) =>
	transaction(ctx, async (t) => {
		await fence(t, ids);
		return fn(t);
	});

/** The edit of the intent a key names, once fence lets this session make it (I-201, I-289). */
export async function editing<T>(
	ctx: OpContext,
	key: z.infer<typeof intentKey>,
	fn: (ctx: OpContext, id: string) => Promise<T>
) {
	const id = await intentId(ctx, key);
	return fenced(ctx, [id], (t) => fn(t, id));
}

/** The intents among these ids (a ref's from, a todo's owners), for fence. */
export async function intentsAmong(ctx: OpContext, ids: string[]) {
	const rows = await ctx.db.query<{ id: string }>(
		'SELECT id FROM intent WHERE id = ANY($1::uuid[])',
		[ids]
	);
	return rows.map((r) => r.id);
}
