import { assertRevisionEditable } from './delivery';
// I-8: agents pull work. A session claims an intent under a lease and keeps it alive with
// heartbeats; nobody else may take it meanwhile. The token rises with every new holder, so
// a holder whose lease lapsed is fenced out once someone else has taken over.
import * as z from 'zod';
import {
	appendTrace,
	HOLDABLE,
	holderOf,
	intentId,
	intentKey,
	intentOps,
	LEASE_S,
	moveIntent
} from './intents';
import { defineOp, OpError, type OpContext, one } from './registry';
import { NEED_LEVELS, waitsOf, waitText } from './needs';
import { startWorker, tellIntents } from './worker';
import { CLAIM_LOCK, transaction } from './tx';

const token = z.number().int().positive();

const who = (ctx: OpContext) =>
	ctx.user.agent ? (ctx.user.client ?? ctx.user.name) : ctx.user.name;

/** How many of the newest trace records the brief names. */
const BRIEF_TRACE = 10;

type Full = Record<string, unknown> & {
	trace: { kind: string; title: string; outcome: string | null; at: string }[];
	gates: { required: boolean }[];
	artifacts: { id: string; kind: string; title: string }[];
};

/**
 * I-216: the brief is intent.get cut down to what the work needs, small enough for an MCP client to
 * keep: its own gates (the global ones are the rules, sent as the MCP instructions), the newest
 * trace titles and how many there are. intent.get still has everything.
 */
async function briefOf(ctx: OpContext, id: string) {
	const get = intentOps.find((o) => o.name === 'intent.get')!.run as (
		c: OpContext,
		i: { intent: string }
	) => Promise<unknown>;
	const full = (await get(ctx, { intent: id })) as Full;
	return {
		...full,
		artifacts: full.artifacts.map(({ id, kind, title }) => ({ id, kind, title })),
		gates: full.gates.filter((g) => g.required),
		trace: full.trace
			.slice(0, BRIEF_TRACE)
			.map(({ kind, title, outcome, at }) => ({ kind, title, outcome, at })),
		trace_count: full.trace.length
	};
}

type Claim = { token: number; expires_at: string };

/** The holder's claim, or not_holder: same session, current token, lease still running. */
async function held(ctx: OpContext, id: string, t: number) {
	const [c] = await ctx.db.query<{ token: number }>(
		`SELECT token::int AS token FROM claim
		 WHERE intent_id = $1 AND holder = $2 AND token = $3 AND expires_at > now()`,
		[id, holderOf(ctx), t]
	);
	if (!c) throw new OpError(403, 'not_holder');
}

export const claimOps = [
	defineOp({
		name: 'intent.claim',
		kind: 'mutation',
		description:
			"Claim an idea, defined or working intent for this session (an idea before your first edit on it, delegated or not: it stays an idea and shows under Define, I-187) and get its brief plus { token, expires_at }: the intent as intent.get, cut to what the work needs (its own gates, not the global ones; the newest 10 trace titles and trace_count; artifacts by id, kind and title), small enough to keep (I-216). Read the rest with intent.get. A defined intent moves to working. Refused with 'claimed' while another session's lease runs; claiming again in the same session renews it. Every execute of this session renews it and answers the board's unread messages for it under board (I-280); intent.heartbeat renews it by itself (default lease 10 minutes), free it with intent.release; it ends by itself when the intent is merged or archived (I-245). While you hold it, every other session's edit of the intent is refused (claimed, I-201); one refused that way stops before any edit and may leave you an intent.message.",
		input: z.object({ intent: intentKey, lease_s: z.number().int().min(60).max(3600).optional() }),
		run: async (ctx, i) => {
			const { id, claim } = await transaction(ctx, async (ctx) => {
				const id = await intentId(ctx, i.intent);
				// I-289: waits for the edits under way (they hold it shared) and holds off new ones.
				await ctx.db.query(`SELECT pg_advisory_xact_lock(${CLAIM_LOCK('$1::text')})`, [id]);
				const intent = await one(
					ctx.db.query<{ state: string }>('SELECT state FROM intent WHERE id = $1', [id])
				);
				// I-187: any idea is claimed to be defined, delegated or not; it stays an idea until the
				// session defines it, and the board shows it under Define with its holder.
				if (!HOLDABLE.includes(intent.state))
					throw new OpError(400, `not_claimable: ${intent.state}`);
				const holder = holderOf(ctx);
				const [before] = await ctx.db.query<{
					holder: string | null;
					agent: string | null;
					actor: string | null;
				}>('SELECT holder, agent, actor FROM claim WHERE intent_id = $1', [id]);
				// One statement decides: free, released, lapsed, or ours to renew.
				const [c] = await ctx.db.query<Claim>(
					`INSERT INTO claim (intent_id, holder, agent, actor, user_id, expires_at)
				 VALUES ($1, $2, $3, $4, $5, now() + make_interval(secs => $6))
				 ON CONFLICT (intent_id) DO UPDATE SET
				   token = CASE WHEN claim.holder = excluded.holder AND claim.expires_at > now()
				                THEN claim.token ELSE claim.token + 1 END,
				   claimed_at = CASE WHEN claim.holder = excluded.holder AND claim.expires_at > now()
				                THEN claim.claimed_at ELSE now() END,
				   holder = excluded.holder, agent = excluded.agent, actor = excluded.actor,
				   user_id = excluded.user_id, expires_at = excluded.expires_at
				 WHERE claim.holder IS NULL OR claim.expires_at <= now() OR claim.holder = excluded.holder
				 RETURNING token::int AS token, expires_at`,
					[
						id,
						holder,
						ctx.user.agent ? (ctx.user.client ?? null) : null,
						ctx.user.name,
						ctx.user.id,
						i.lease_s ?? LEASE_S
					]
				);
				if (!c) throw new OpError(403, 'claimed');
				const renewed = before?.holder === holder;
				if (before?.holder && !renewed)
					await appendTrace(ctx, {
						about: [id],
						kind: 'note',
						title: `Lease of ${before.agent ?? before.actor} expired`,
						description: 'Taken over by another session.',
						outcome: 'fail'
					});
				if (!renewed)
					await appendTrace(ctx, {
						about: [id],
						kind: 'note',
						title: `Claimed by ${who(ctx)}`,
						description: `Lease until ${new Date(c.expires_at).toISOString()}`
					});
				if (intent.state === 'defined') await moveIntent(ctx, id, 'defined', 'working', 'Claimed');
				return { id, claim: c };
			});
			// Read after the claim commits: intent.get's reads run side by side, on the pool.
			return { claim, brief: await briefOf(ctx, id) };
		}
	}),
	defineOp({
		name: 'intent.heartbeat',
		kind: 'mutation',
		description:
			"Extend this session's lease on an intent; refused with not_holder if the lease lapsed and someone else took it, or the token is stale, and with not_claimable once the intent left idea, defined and working: moving it to merged or archived ends its claim on the server (I-245).",
		input: z.object({
			intent: intentKey,
			token,
			lease_s: z.number().int().min(60).max(3600).optional()
		}),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			// I-245: nothing renews a claim on an intent past working; its move ended the claim.
			const [intent] = await ctx.db.query<{ state: string }>(
				'SELECT state FROM intent WHERE id = $1',
				[id]
			);
			if (intent && !HOLDABLE.includes(intent.state))
				throw new OpError(400, `not_claimable: ${intent.state}`);
			// A lapsed lease nobody took over may still be renewed: the token proves nothing happened.
			const [c] = await ctx.db.query<Claim>(
				`UPDATE claim SET expires_at = now() + make_interval(secs => $4)
				 WHERE intent_id = $1 AND holder = $2 AND token = $3
				 RETURNING token::int AS token, expires_at`,
				[id, holderOf(ctx), i.token, i.lease_s ?? LEASE_S]
			);
			if (!c) throw new OpError(403, 'not_holder');
			return c;
		}
	}),
	defineOp({
		name: 'intent.release',
		kind: 'mutation',
		description: "Free this session's claim on an intent; writes a trace record with why.",
		input: z.object({ intent: intentKey, token, why: z.string().trim().max(200).optional() }),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			await held(ctx, id, i.token);
			await ctx.db.query(
				`UPDATE claim SET holder = NULL, expires_at = now() WHERE intent_id = $1`,
				[id]
			);
			return appendTrace(ctx, {
				about: [id],
				kind: 'note',
				title: `Released by ${who(ctx)}`,
				description: i.why
			});
		}
	}),
	defineOp({
		name: 'intent.delegate',
		kind: 'mutation',
		description:
			"Delegate an intent (usually an idea) to an agent kind ('claude'), or null to take it back. On live a new delegation to Claude starts its own cloud session (I-215): live fires the Maia cloud worker, which claims it and builds it. One that needs intents not yet at their level (intent.needs) waits, says so on its trace, and starts when the last of them lands (I-260).",
		input: z.object({
			intent: intentKey,
			to: z.enum(['claude']).nullable(),
			note: z.string().trim().max(280).optional()
		}),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			const row = await one(
				ctx.db.query<{
					state: string;
					delegate_to: string | null;
					name: string;
					title: string;
				}>(`SELECT state, delegate_to, 'I-' || seq AS name, title FROM intent WHERE id = $1`, [id])
			);
			if (i.to && !HOLDABLE.includes(row.state))
				throw new OpError(400, `not_delegable: ${row.state}`);
			await ctx.db.query(
				`UPDATE intent SET delegate_to = $2, delegated_at = CASE WHEN $2::text IS NULL THEN NULL ELSE now() END,
				   updated_at = now() WHERE id = $1`,
				[id, i.to]
			);
			const done = await appendTrace(ctx, {
				about: [id],
				kind: 'decided',
				title: i.to ? `Delegated to ${i.to}` : 'Delegation withdrawn',
				description: i.note
			});
			if (i.to === 'claude' && row.delegate_to !== 'claude')
				await startWorker(ctx, { id, name: row.name, title: row.title });
			// I-265: taken back, its actor stops waiting or starting.
			if (!i.to && row.delegate_to === 'claude')
				await tellIntents(ctx, [{ key: id, type: 'withdraw', payload: {} }]);
			return done;
		}
	}),
	// I-260: the order of work is links between intents, not a phrase in a description.
	defineOp({
		name: 'intent.needs',
		kind: 'mutation',
		description:
			"Set what an intent needs before its work may start, replacing its list: other intents, each at level 'merged' (default: its code is on main, to build on) or 'live' (its behaviour runs on live). Only while the intent is idea, defined or working. Refused for an unknown intent (not_found), the intent itself (self) and a cycle (cycle). A delegation to Claude waits until every need has reached its level, and its worker starts when the last one does; an archived need never lands, so its card says so and a person decides. Set one only where the intent calls, imports, extends or removes code not on main yet (I-367): touching the same files is never a need, since slices that share files merge main and live heals the conflict.",
		input: z.object({
			intent: intentKey,
			needs: z
				.array(z.object({ intent: intentKey, level: z.enum(NEED_LEVELS).default('merged') }))
				.max(20)
		}),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			const { done, wake } = await transaction(ctx, async (ctx) => {
				await assertRevisionEditable(ctx, id);
				const row = await one(
					ctx.db.query<{
						state: string;
						name: string;
						title: string;
						free: boolean;
					}>(
						`SELECT i.state, 'I-' || i.seq AS name, i.title,
				        (i.delegate_to = 'claude' AND i.pr_number IS NULL) AS free
				 FROM intent i WHERE i.id = $1`,
						[id]
					)
				);
				if (!HOLDABLE.includes(row.state)) throw new OpError(400, `landed: ${row.state}`);
				const keys = i.needs.map((n) => String(n.intent));
				const named = await ctx.db.query<{ id: string; key: string; name: string }>(
					`SELECT x.id, k.key, 'I-' || x.seq AS name FROM unnest($1::text[]) AS k (key)
				 JOIN intent x ON x.id::text = k.key OR 'I-' || x.seq = upper(k.key) OR x.seq::text = k.key`,
					[keys]
				);
				const idOf = new Map(named.map((n) => [n.key, n]));
				const missing = keys.filter((k) => !idOf.has(k));
				if (missing.length) throw new OpError(404, `not_found: ${missing.join(', ')}`);
				const needs = i.needs.map((n) => {
					const x = idOf.get(String(n.intent))!;
					return { id: x.id, name: x.name, level: n.level };
				});
				if (needs.some((n) => n.id === id))
					throw new OpError(400, 'self: an intent cannot need itself');
				const [loop] = await ctx.db.query<{ name: string }>(
					`WITH RECURSIVE up (id) AS (
				   SELECT unnest($1::uuid[])
				   UNION SELECT n.need_id FROM intent_need n JOIN up ON n.intent_id = up.id
				 ) SELECT 'I-' || x.seq AS name FROM up JOIN intent x ON x.id = up.id WHERE up.id = $2 LIMIT 1`,
					[needs.map((n) => n.id), id]
				);
				if (loop)
					throw new OpError(400, `cycle: ${row.name} is already needed by what it would need`);
				const before = (await waitsOf(ctx, [id])).get(id) ?? [];
				await ctx.db.query(
					`WITH gone AS (DELETE FROM intent_need WHERE intent_id = $1 AND NOT (need_id = ANY($2::uuid[])))
				 INSERT INTO intent_need (intent_id, need_id, level)
				 SELECT $1, n, l FROM unnest($2::uuid[], $3::text[]) AS t (n, l)
				 ON CONFLICT (intent_id, need_id) DO UPDATE SET level = EXCLUDED.level`,
					[id, needs.map((n) => n.id), needs.map((n) => n.level)]
				);
				const after = (await waitsOf(ctx, [id])).get(id) ?? [];
				const done = await appendTrace(ctx, {
					about: [id, ...needs.map((n) => n.id)],
					kind: 'decided',
					title: after.length ? `Needs ${waitText(after)}` : 'Waits for nothing',
					description: `Its needs: ${needs.length ? needs.map((n) => `${n.name} (${n.level})`).join(', ') : 'none'}.`
				});
				return {
					done,
					wake:
						row.free && before.length && !after.length
							? { id, name: row.name, title: row.title }
							: null
				};
			});
			if (wake) await startWorker(ctx, wake);
			return done;
		}
	}),
	// I-260: the board's cards say what they wait for.
	defineOp({
		name: 'intent.waits',
		kind: 'query',
		description:
			'What each unlanded intent still waits for, by intent id: its needs (intent.needs) not yet at their level, as text such as "I-1, I-2 (live), I-3 (archived)". Intents that wait for nothing are left out.',
		input: z.object({}),
		run: async (ctx) => {
			const ids = await ctx.db.query<{ id: string }>(
				`SELECT DISTINCT n.intent_id AS id FROM intent_need n JOIN intent i ON i.id = n.intent_id
				 WHERE i.state = ANY($1::text[]) ORDER BY n.intent_id LIMIT 500`,
				[HOLDABLE]
			);
			const waits = await waitsOf(
				ctx,
				ids.map((r) => r.id)
			);
			return Object.fromEntries(
				[...waits].filter(([, w]) => w.length).map(([id, w]) => [id, waitText(w)])
			);
		}
	}),
	// I-49: work that waits for a person says so on its card, and workers leave it alone.
	defineOp({
		name: 'intent.ask',
		kind: 'mutation',
		description:
			"Say an intent waits for a person's decision (for example loosening an approved gate). The question shows on its card and workers are not offered it until intent.decide answers it.",
		input: z.object({ intent: intentKey, question: z.string().trim().min(1).max(280) }),
		run: (ctx, i) =>
			setDecision(ctx, i.intent, i.question, 'blocked', `Needs a decision: ${i.question}`)
	}),
	defineOp({
		name: 'intent.decide',
		kind: 'mutation',
		description:
			'Answer the question an intent waits on (intent.ask): clears it from the card and offers the intent to workers again.',
		input: z.object({ intent: intentKey, decision: z.string().trim().min(1).max(280) }),
		run: (ctx, i) => setDecision(ctx, i.intent, null, 'decided', `Decided: ${i.decision}`)
	}),
	defineOp({
		name: 'intent.message',
		kind: 'mutation',
		description:
			'Leave a message for whoever works on an intent; the holding session reads it once with intent.inbox.',
		input: z.object({ intent: intentKey, body: z.string().trim().min(1).max(4000) }),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			const [w] = await ctx.db.query<{ id: string; txid: string }>(
				`INSERT INTO inbox (id, intent_id, body, sender) VALUES ($1, $2, $3, $4)
				 RETURNING id, pg_current_xact_id()::text AS txid`,
				[crypto.randomUUID(), id, i.body, who(ctx)]
			);
			return w;
		}
	}),
	defineOp({
		name: 'intent.inbox',
		kind: 'mutation',
		description:
			'Unread messages for the intent this session holds, oldest first; each is returned once.',
		input: z.object({ intent: intentKey, token }),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			await held(ctx, id, i.token);
			const messages = await ctx.db.query(
				`UPDATE inbox SET read_at = now() WHERE id IN (
				   SELECT id FROM inbox WHERE intent_id = $1 AND read_at IS NULL ORDER BY seq FOR UPDATE)
				 RETURNING body, sender, at, seq`,
				[id]
			);
			messages.sort((a, b) => Number(a.seq) - Number(b.seq));
			return { messages: messages.map(({ body, sender, at }) => ({ body, sender, at })) };
		}
	})
];

/** Sets or clears the question an intent waits on, with its trace record (I-49). */
async function setDecision(
	ctx: OpContext,
	key: z.infer<typeof intentKey>,
	question: string | null,
	kind: 'blocked' | 'decided',
	title: string
) {
	const id = await intentId(ctx, key);
	await ctx.db.query('UPDATE intent SET needs_decision = $2, updated_at = now() WHERE id = $1', [
		id,
		question
	]);
	return appendTrace(ctx, {
		about: [id],
		kind,
		title,
		outcome: question ? 'open' : 'ok'
	});
}
