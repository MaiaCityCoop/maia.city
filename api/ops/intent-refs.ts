import * as z from 'zod';
import { IS_DELIVERED, STATE_NOT_IN, UNBUILT } from '../intent-lifecycle';
import {
	intentKey,
	intentId,
	editing,
	fenced,
	title,
	link,
	type Write,
	TXID,
	intentsAmong
} from './intent-edit';
import { defineOp, OpError, type OpContext, one } from './registry';
import { offsetOf, paged, PAGING } from './page';
import { tx } from './brain-store';
import { assertRevisionEditable } from './delivery';

const uuid = z.uuid();
const reference = z.object({
	from: uuid,
	rel: z.enum(['todo', 'artifact', 'requires', 'about']),
	to: uuid
});

/**
 * I-91: a delivered intent's gates are measured by every run (plannedGates), so unlinking one
 * would drop it outside the intent pipeline. Such a gate goes by a retirement merged on an intent.
 */
async function refuseDelivered(ctx: OpContext, intent: string) {
	const [row] = await ctx.db.query(
		`SELECT 1 FROM intent WHERE id = $1 AND ${IS_DELIVERED('state')}`,
		[intent]
	);
	if (row) throw new OpError(403, 'gate_pipeline: retire the gate on an intent instead');
}

/** The intents a todo belongs to, for fence. */
async function todoOwners(ctx: OpContext, todo: string) {
	const rows = await ctx.db.query<{ id: string }>(
		`SELECT r.from_id AS id FROM ref r JOIN intent i ON i.id = r.from_id
		 WHERE r.to_id = $1 AND r.rel = 'todo'`,
		[todo]
	);
	return rows.map((r) => r.id);
}

export const intentRefOps = [
	defineOp({
		name: 'todo.add',
		kind: 'mutation',
		description: 'Add a todo to an intent (or to any entity by its id, given as about).',
		input: z.object({
			intent: intentKey.optional(),
			about: uuid.optional(),
			title: title(200)
		}),
		run: async (ctx, i) => {
			const owner = i.about ?? (i.intent !== undefined ? await intentId(ctx, i.intent) : null);
			if (!owner) throw new OpError(400, 'bad_input: intent or about is required');
			return fenced(ctx, await intentsAmong(ctx, [owner]), async (ctx) => {
				const id = crypto.randomUUID();
				await ctx.db.query('INSERT INTO todo (id, title, created_by) VALUES ($1, $2, $3)', [
					id,
					i.title,
					ctx.user.id
				]);
				const txid = await link(ctx, owner, 'todo', id);
				return { id, txid };
			});
		}
	}),
	defineOp({
		name: 'todo.update',
		kind: 'mutation',
		description:
			'Rename a todo or mark it done / not done. A todo no longer needed is closed with drop: the reason (I-144); it then counts as done and shows the reason. done: true clears a reason.',
		input: z.object({
			id: uuid,
			title: title(200).optional(),
			done: z.boolean().optional(),
			drop: title(200).optional()
		}),
		run: async (ctx, i) => {
			if (i.drop !== undefined && i.done !== undefined)
				throw new OpError(400, 'bad_input: give done or drop, not both');
			const done = i.drop !== undefined ? true : (i.done ?? null);
			return fenced(ctx, await todoOwners(ctx, i.id), async (ctx) => {
				const written = await one(
					ctx.db.query<Write>(
						`UPDATE todo SET title = coalesce($2, title), done = coalesce($3, done),
					   dropped = CASE WHEN $4::text IS NOT NULL THEN $4 WHEN $3 IS NOT NULL THEN NULL ELSE dropped END,
					   updated_at = now()
					 WHERE id = $1 RETURNING id, ${TXID}`,
						[i.id, i.title ?? null, done, i.drop ?? null]
					)
				);
				return written;
			});
		}
	}),
	defineOp({
		name: 'todo.remove',
		kind: 'mutation',
		description:
			"Delete a todo and every link to it. Refused (open_work) once its intent is past defined: close it with todo.update's drop and a reason instead (I-144).",
		input: z.object({ id: uuid }),
		run: async (ctx, { id }) => {
			return fenced(ctx, await todoOwners(ctx, id), async (ctx) => {
				const [built] = await ctx.db.query(
					`SELECT 1 FROM ref r JOIN intent i ON i.id = r.from_id
				 WHERE r.to_id = $1 AND r.rel = 'todo' AND ${STATE_NOT_IN('i.state', UNBUILT)}`,
					[id]
				);
				if (built) throw new OpError(400, 'open_work: drop the todo with a reason instead');
				// I-244: the links and the todo go together, or neither does.
				return tx(ctx, async (q) => {
					await q('DELETE FROM ref WHERE to_id = $1 OR from_id = $1', [id]);
					return one(q<Write>(`DELETE FROM todo WHERE id = $1 RETURNING id, ${TXID}`, [id]));
				});
			});
		}
	}),

	defineOp({
		name: 'ref.add',
		kind: 'mutation',
		description:
			'Link two existing entities: rel is todo, artifact, requires (intent -> gate) or about (trace -> anything).',
		input: reference,
		run: async (ctx, i) => {
			return fenced(ctx, await intentsAmong(ctx, [i.from]), async (ctx) => {
				if (i.rel === 'requires') await assertRevisionEditable(ctx, i.from);
				return { id: i.to, txid: await link(ctx, i.from, i.rel, i.to) };
			});
		}
	}),
	defineOp({
		name: 'ref.remove',
		kind: 'mutation',
		description:
			"Remove a link between two entities. The entities themselves stay. A delivered intent's requires (merged, proposal, shipping, live) are what main measures, so they are refused (gate_pipeline): retire the gate on an intent instead (I-91).",
		input: reference,
		run: async (ctx, i) => {
			return fenced(ctx, await intentsAmong(ctx, [i.from]), async (ctx) => {
				if (i.rel === 'requires') {
					await assertRevisionEditable(ctx, i.from);
					await refuseDelivered(ctx, i.from);
				}
				const row = await one(
					ctx.db.query<{ txid: string }>(
						`DELETE FROM ref WHERE from_id = $1 AND rel = $2 AND to_id = $3 RETURNING ${TXID}`,
						[i.from, i.rel, i.to]
					)
				);
				return { id: i.to, txid: row.txid };
			});
		}
	}),

	defineOp({
		name: 'gate.list',
		kind: 'query',
		description:
			'All gates: global ones apply to every intent; referenced ones only to the intents that require them. Read the global gates as working instructions. No measured values: for those, and for which ratchets are not at their target, read gate.library (ratchet: true).' +
			PAGING(100),
		input: z.object({ scope: z.enum(['global', 'referenced']).optional(), ...paged(100, 500) }),
		run: (ctx, { scope, limit, cursor }) =>
			ctx.db.query(
				`SELECT g.id, 'G-' || g.seq AS name, g.title, g.description, g.runner, g.spec, g.rule,
				        g.strength, g.scope, g.baseline, g.state, g.def_hash,
				        (SELECT count(*)::int FROM ref r WHERE r.to_id = g.id AND r.rel = 'requires') AS required_by
				 FROM gate g WHERE $1::text IS NULL OR g.scope = $1 ORDER BY g.scope DESC, g.seq LIMIT $2 OFFSET $3`,
				[scope ?? null, limit, offsetOf(cursor)]
			)
	}),
	defineOp({
		name: 'intent.require',
		kind: 'mutation',
		description: 'Make an intent require a gate (by gate id). Undo with ref.remove (rel requires).',
		input: z.object({ intent: intentKey, gate: uuid }),
		run: async (ctx, i) => {
			return editing(ctx, i.intent, async (ctx, id) => {
				await assertRevisionEditable(ctx, id);
				await one(ctx.db.query('SELECT 1 FROM gate WHERE id = $1', [i.gate]));
				return { id, txid: await link(ctx, id, 'requires', i.gate) };
			});
		}
	})
];
