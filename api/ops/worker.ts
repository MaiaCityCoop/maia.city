// Read claims and dependencies before messaging an explicitly delegated intent.
import { getFire } from '../cloud-worker';
import { run, sendMany } from './actors';
import { HOLDABLE, meets } from '../intent-lifecycle';
import './intent-actor';
import { NEED_LEVELS, waitsOf, waitText } from './needs';
import type { OpContext } from './registry';

type Delegated = { id: string; name: string; title: string };
/** A message to an intent's actor (api/ops/intent-actor.ts). */
type IntentMessage = { key: string; type: string; payload?: unknown };

/**
 * I-265: sends intent actors their messages and handles them now, as far as their inboxes allow:
 * one pass, then a second for the answers the outbox sent back (an effect's reply), so an op's
 * caller sees its fire's outcome before the op returns, as before the flow ran on actors.
 */
export async function tellIntents(ctx: OpContext, ms: IntentMessage[]) {
	if (!ms.length) return;
	await sendMany(
		ctx,
		ms.map((m) => ({ kind: 'intent', ...m }))
	);
	const only = ms.length === 1 ? { kind: 'intent', key: ms[0]!.key } : undefined;
	for (let pass = 0; pass < 2; pass++) await run(ctx, { budgetMs: 10_000, only });
}

/**
 * What the actor cannot read itself: whether the task's token is here, and per intent whether a
 * session holds its claim (it is at work) or a fire for it already waits in the outbox (at most one
 * start waits at a time), in one read.
 */
async function worldOf(ctx: OpContext, ids: string[]) {
	const busy = await ctx.db.query<{ id: string }>(
		`SELECT d.id FROM unnest($1::text[]) AS d(id)
		 WHERE EXISTS (SELECT 1 FROM claim c WHERE c.intent_id = d.id::uuid AND c.holder IS NOT NULL
		               AND c.expires_at > now())
		    OR EXISTS (SELECT 1 FROM forge_outbox o WHERE o.key = 'fire:' || d.id AND o.sent_at IS NULL)`,
		[ids]
	);
	const held = new Set(busy.map((b) => b.id));
	const fire = !!getFire();
	return (id: string) => ({ fire, busy: held.has(id) });
}

/** Starts the workers of these intents: a message of this type to each one's actor. */
async function launchAll(
	ctx: OpContext,
	type: string,
	intents: (Delegated & { waits?: string })[]
) {
	if (!intents.length) return;
	const w = await worldOf(
		ctx,
		intents.map((i) => i.id)
	);
	await tellIntents(
		ctx,
		intents.map((i) => ({
			key: i.id,
			type,
			payload: { name: i.name, title: i.title, waits: i.waits ?? '', ...w(i.id) }
		}))
	);
}

/** Each of the given intents with what it still waits for (I-260), in one read. */
async function withWaits<T extends Delegated>(ctx: OpContext, rows: T[]) {
	const waits = await waitsOf(
		ctx,
		rows.map((r) => r.id)
	);
	return rows.map((r) => ({ ...r, waits: waits.get(r.id) ?? [] }));
}

/** Start an explicit delegation when its dependencies are satisfied. */
export async function startWorker(ctx: OpContext, intent: Delegated) {
	const [{ waits }] = await withWaits(ctx, [intent]);
	await launchAll(ctx, 'delegate', [{ ...intent, waits: waitText(waits) }]);
}

/** The delegations nobody works on yet: delegated to Claude, no PR, no live claim (I-260). */
const FREE_DELEGATIONS = `i.delegate_to = 'claude' AND i.pr_number IS NULL AND i.state = ANY($1::text[])
	AND NOT EXISTS (SELECT 1 FROM claim c WHERE c.intent_id = i.id AND c.holder IS NOT NULL AND c.expires_at > now())`;

/** At most this many delegations are read at once: the ones a landing frees. */
const DELEGATIONS_MAX = 200;

/**
 * I-260: an intent moved from one state to another (moved: its id); start the worker of every free delegation whose
 * need on it this move met, and that now waits for nothing else. moveIntent calls it on every move
 * to merged or further, so a 'live' need starts its worker when the intent reaches live.
 */
export async function startFreed(ctx: OpContext, moved: string, from: string, to: string) {
	// I-265: its own actor hears that it landed, if it has one that has not ended.
	const [own] = await ctx.db.query(
		`SELECT 1 FROM actor WHERE kind = 'intent' AND key = $1 AND state <> 'done'`,
		[moved]
	);
	if (own) await tellIntents(ctx, [{ key: moved, type: 'landed', payload: {} }]);
	const levels = NEED_LEVELS.filter((l) => meets(l, to) && !meets(l, from));
	if (!levels.length) return;
	const needing = await ctx.db.query<Delegated>(
		`SELECT i.id, 'I-' || i.seq AS name, i.title FROM intent i
		 JOIN intent_need n ON n.intent_id = i.id AND n.need_id = $2 AND n.level = ANY($3::text[])
		 WHERE ${FREE_DELEGATIONS}
		 ORDER BY i.delegated_at, i.id LIMIT $4`,
		[HOLDABLE, moved, levels, DELEGATIONS_MAX]
	);
	const free = (await withWaits(ctx, needing)).filter((r) => !r.waits.length);
	await launchAll(
		ctx,
		'freed',
		free.map(({ id, name, title }) => ({ id, name, title }))
	);
}
