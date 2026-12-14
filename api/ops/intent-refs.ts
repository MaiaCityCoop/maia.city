import { GATE_BASELINE } from './gate-columns';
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
import { noteTodo } from './task-notes';
import { transaction } from './tx';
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

/** The intents a todo belongs to; none for anything else. */
async function ownersOf(ctx: OpContext, todo: string) {
	const rows = await ctx.db.query<{ id: string }>(
		`SELECT i.id FROM ref r JOIN intent i ON i.id = r.from_id
		 WHERE r.to_id = $1 AND r.rel = 'todo' ORDER BY i.id`,
		[todo]
	);
	return rows.map((r) => r.id);
}

// Lock the todo before reading its owners. Otherwise a simultaneous link to a
// pinned intent could miss a reopen, with each operation seeing the old state.
function editTodo<T>(
	ctx: OpContext,
	id: string,
	edit: (t: OpContext, owners: string[], done: boolean) => Promise<T>,
	from?: string
) {
	return transaction(ctx, async (t) => {
		const { done } = await one(
			t.db.query<{ done: boolean }>('SELECT done FROM todo WHERE id=$1 FOR UPDATE', [id])
		);
		const owners = from ? await intentsAmong(t, [from]) : await ownersOf(t, id);
		return fenced(t, owners, (locked) => edit(locked, owners, done));
	});
}

/**
 * I-462: a record live wrote is a fact that decides: READY, a verdict, a withdrawal, a question and its
 * answer (they carry data), and who claimed the intent. Its links are as fixed as the record, for
 * everyone. Only what a caller wrote as a note may name one more entity, or one less.
 */
async function refuseRecord(ctx: OpContext, from: string) {
	const [fact] = await ctx.db.query(
		`SELECT 1 FROM trace WHERE id = $1
		 AND (data IS NOT NULL OR title LIKE 'Claimed by %' OR title LIKE 'Needs a decision: %')`,
		[from]
	);
	if (fact)
		throw new OpError(
			403,
			'record: live wrote this record and decides by it, so its links stay. Write a new record instead'
		);
}

async function editRef<T>(
	ctx: OpContext,
	i: z.infer<typeof reference>,
	edit: (t: OpContext, open: boolean) => Promise<T>
) {
	await refuseRecord(ctx, i.from);
	if (i.rel === 'todo') return editTodo(ctx, i.to, (t, _, done) => edit(t, !done), i.from);
	// A link from a todo (the gate that proves it) is an edit of the intent the todo belongs to.
	const owners = [...(await intentsAmong(ctx, [i.from])), ...(await ownersOf(ctx, i.from))];
	return fenced(ctx, owners, (t) => edit(t, false));
}

async function requireDrop(ctx: OpContext, owners: string[]) {
	const rows = await ctx.db.query<{ built: boolean }>(
		`SELECT ${STATE_NOT_IN('state', UNBUILT)} AS built FROM intent
		 WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
		[owners]
	);
	if (rows.some((row) => row.built))
		throw new OpError(400, 'open_work: drop the todo with a reason instead');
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
				await assertRevisionEditable(ctx, owner);
				const id = crypto.randomUUID();
				await ctx.db.query('INSERT INTO todo (id, title, created_by) VALUES ($1, $2, $3)', [
					id,
					i.title,
					ctx.user.id
				]);
				const txid = await link(ctx, owner, 'todo', id);
				await noteTodo(ctx, await intentsAmong(ctx, [owner]), `Todo added: ${i.title}`);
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
			return editTodo(ctx, i.id, async (ctx, owners) => {
				if (done === false) for (const id of owners) await assertRevisionEditable(ctx, id);
				const { title: words, ...write } = await one(
					ctx.db.query<Write & { title: string }>(
						`UPDATE todo SET title = coalesce($2, title), done = coalesce($3, done),
					   dropped = CASE WHEN $4::text IS NOT NULL THEN $4 WHEN $3 IS NOT NULL THEN NULL ELSE dropped END,
					   updated_at = now()
					 WHERE id = $1 RETURNING id, title, ${TXID}`,
						[i.id, i.title ?? null, done, i.drop ?? null]
					)
				);
				const change = i.drop ? 'dropped' : done ? 'done' : done === false ? 'reopened' : 'renamed';
				await noteTodo(ctx, owners, `Todo ${change}: ${words}`);
				return write;
			});
		}
	}),
	defineOp({
		name: 'todo.remove',
		kind: 'mutation',
		description:
			"Delete a todo and every link to it. Refused (open_work) once its intent is past defined: close it with todo.update's drop and a reason instead (I-144).",
		input: z.object({ id: uuid }),
		run: (ctx, { id }) =>
			editTodo(ctx, id, async (t, owners) => {
				await requireDrop(t, owners);
				const { title: words, ...write } = await one(
					t.db.query<Write & { title: string }>(
						`WITH unlinked AS (DELETE FROM ref WHERE to_id=$1 OR from_id=$1)
 DELETE FROM todo WHERE id=$1 RETURNING id, title, ${TXID}`,
						[id]
					)
				);
				await noteTodo(t, owners, `Todo removed: ${words}`);
				return write;
			})
	}),

	defineOp({
		name: 'ref.add',
		kind: 'mutation',
		description:
			'Link two existing entities: rel is todo, artifact, requires (intent -> gate) or about (trace -> anything, todo -> the gate that proves it).',
		input: reference,
		run: async (ctx, i) => {
			return editRef(ctx, i, async (ctx, open) => {
				if (open || i.rel === 'requires') await assertRevisionEditable(ctx, i.from);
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
			return editRef(ctx, i, async (ctx, open) => {
				if (open) await requireDrop(ctx, [i.from]);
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
				        g.strength, g.scope, ${GATE_BASELINE}, g.state, g.def_hash,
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
