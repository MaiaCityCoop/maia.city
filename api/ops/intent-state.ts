import { assertNoPendingPr, reserveBranch } from './pr-ownership';
import * as z from 'zod';
import { HOLDABLE, isDelivered, MOVE_SQL, STATES } from '../intent-lifecycle';
import { intentKey, editing, holderOf, title, type Write, TXID } from './intent-edit';
import { appendTrace } from './trace';
import { defineOp, OpError, type OpContext, one } from './registry';
import { transaction } from './tx';
import { assertRevisionEditable } from './delivery';
import { touchesOf } from '../overlaps';
import { intentTwins } from './duplicates';
import { mustContain } from './submission';
import { isAgent } from '../access';

const state = z.enum(STATES);

function assertManualState(to: string) {
	if (isDelivered(to)) throw new OpError(400, 'delivery_state_owned');
}

const markdown = z.string().max(200_000).optional();
const textFields = {
	description: z.string().trim().max(280).optional(),
	goal: markdown,
	research: markdown
};
// I-37: the goal says how first principles apply: a "## First principles" heading with text under it.
const FIRST_PRINCIPLES = /^##[ \t]+first principles[ \t]*$((?:\n(?!#).*)*)/im;
const hasFirstPrinciples = (goal: string) => /\S/.test(FIRST_PRINCIPLES.exec(goal)?.[1] ?? '');

/**
 * I-245: a claim lives only while its intent is in work. A move out of the working states (merged,
 * archived) or back from them (a hand-back) ends whatever claim is held, on the server, whoever
 * moved it, so every client gets G-91 without doing anything. Called before the state record so
 * that record stays the newest (G-21).
 */
async function endClaim(ctx: OpContext, id: string, from: string, to: string) {
	if (HOLDABLE.includes(from) && HOLDABLE.includes(to)) return;
	const [c] = await ctx.db.query<{ agent: string | null; actor: string | null }>(
		`UPDATE claim SET holder = NULL, expires_at = now()
		 WHERE intent_id = $1 AND holder IS NOT NULL AND expires_at > now()
		 RETURNING agent, actor`,
		[id]
	);
	if (c)
		await appendTrace(ctx, {
			about: [id],
			kind: 'note',
			title: `Claim of ${c.agent ?? c.actor ?? 'a session'} ended: ${to}`,
			description: 'The intent left the working states; the next session claims it freely (I-245).'
		});
}

/** True while the caller holds a running claim on the intent. */
async function holds(ctx: OpContext, id: string) {
	const [c] = await ctx.db.query(
		'SELECT 1 FROM claim WHERE intent_id = $1 AND holder = $2 AND expires_at > now()',
		[id, holderOf(ctx)]
	);
	return !!c;
}

/**
 * Moves an intent from the state its caller read to another and records it on its trace, with the
 * reason. Compare-and-set (I-294): when the intent has already left from (a promotion, another
 * pass), nothing moves, nothing is traced, and it answers null.
 */
export async function moveIntent(
	ctx: OpContext,
	id: string,
	from: string,
	to: string,
	why: string
) {
	return transaction(ctx, async (t) => {
		assertManualState(to);
		if (from !== to) await assertRevisionEditable(t, id);
		return applyMove(t, id, from, to, why);
	});
}

// Both callers hold the edit transaction and have checked admission. State,
// claim and trace must commit together. Reordering alone emits no transition.
async function applyMove(
	ctx: OpContext,
	id: string,
	from: string,
	to: string,
	why?: string,
	position?: number
) {
	const [moved] = await ctx.db.query<Write>(MOVE_SQL, [id, from, to, position ?? null]);
	if (!moved || from === to) return moved ?? null;
	await endClaim(ctx, id, from, to);
	return appendTrace(ctx, {
		about: [id],
		kind: 'state',
		title: `${from} -> ${to}`,
		description: why
	});
}

/**
 * What a PR opening does to its intent: the delegation ends (I-43), the work continues on the PR,
 * and a defined intent moves to working (I-58).
 */
export type PrLink = { state: string; delegate_to: string | null };

// Both paths already hold the intent row from UPDATE ... RETURNING in this transaction.
export async function prOpened(ctx: OpContext, id: string, pr: number, row: PrLink) {
	if (row.delegate_to) {
		await ctx.db.query('UPDATE intent SET delegate_to=NULL, delegated_at=NULL WHERE id=$1', [id]);
		await appendTrace(ctx, {
			about: [id],
			kind: 'note',
			title: `Delegation cleared: PR #${pr} opened`,
			description: `Was delegated to ${row.delegate_to}; the work continues on the PR.`
		});
	}

	if (row.state === 'defined') return moveIntent(ctx, id, 'defined', 'working', `PR #${pr} opened`);
	return null;
}

type Defined = { state: string; research: string; goal: string; gates: number; todos: number };
const defined = (ctx: OpContext, id: string) =>
	one(
		ctx.db.query<Defined>(
			`SELECT i.state, i.research, i.goal,
			        (SELECT count(*)::int FROM ref r WHERE r.from_id = i.id AND r.rel = 'requires') AS gates,
			        (SELECT count(*)::int FROM ref r WHERE r.from_id = i.id AND r.rel = 'todo') AS todos
			 FROM intent i WHERE i.id = $1`,
			[id]
		)
	);
const missingOf = (i: Defined) =>
	[
		!i.research.trim() && 'research',
		!i.goal.trim() && 'goal',
		i.goal.trim() && !hasFirstPrinciples(i.goal) && 'a first principles section in the goal',
		i.gates === 0 && 'a referenced gate',
		i.todos === 0 && 'a todo'
	].filter((m): m is string => !!m);

/** I-462: what its definition still lacks, by the rule that lets an idea become defined. */
export const missingDefinition = async (ctx: OpContext, id: string) =>
	missingOf(await defined(ctx, id));

export const intentStateOps = [
	defineOp({
		name: 'intent.create',
		kind: 'mutation',
		description:
			'Add an intent at the end of its column (state "idea" unless given). Only Live assigns delivered states. goal and research are Markdown.',
		input: z.object({
			id: z.uuid().optional(),
			title: title(120),
			...textFields,
			state: state.optional()
		}),
		run: (ctx, i) =>
			transaction(ctx, async (ctx) => {
				assertManualState(i.state ?? 'idea');
				const w = await one(
					ctx.db.query<Write>(
						`INSERT INTO intent (id, title, description, goal, research, state, position, created_by)
					 VALUES ($1, $2, $3, $4, $5, $6, (SELECT coalesce(max(position), 0) + 1 FROM intent), $7)
					 RETURNING id, ${TXID}`,
						[
							i.id ?? crypto.randomUUID(),
							i.title,
							i.description ?? '',
							i.goal ?? '',
							i.research ?? '',
							i.state ?? 'idea',
							ctx.user.id
						]
					)
				);
				// I-86: an intent with the same title already open is reported for reuse, not merged.
				return { ...w, duplicates: await intentTwins(ctx, w.id, i.title) };
			})
	}),
	defineOp({
		name: 'intent.update',
		kind: 'mutation',
		description:
			"Change an intent's fields (not its state: use intent.move). Pass null for branch or pr_number to clear them. Setting pr_number on a defined intent moves it to working: an open PR is work in progress.",
		input: z.object({
			intent: intentKey,
			title: title(120).optional(),
			...textFields,
			position: z.number().optional(),
			branch: z.string().max(200).nullable().optional(),
			pr_number: z.number().int().positive().nullable().optional()
		}),
		run: async (ctx, i) => {
			return editing(ctx, i.intent, async (ctx, id) => {
				if (i.branch !== undefined || i.pr_number !== undefined) {
					const prior = await assertRevisionEditable(ctx, id, i);
					if (prior) {
						const branch = i.branch === undefined ? prior.branch : i.branch;
						const pr = i.pr_number === undefined ? prior.pr_number : i.pr_number;
						// The intent row lock fences new requests by this owner. An unlinked draft may share a branch.
						if (prior.branch && (!pr || branch !== prior.branch))
							await assertNoPendingPr(ctx, prior.branch, id);
						if (branch && pr) await reserveBranch(ctx, id, branch, true);
					}
				}
				// I-43: an open PR ends the delegation; the agent's work now lives on the PR.
				const [w] = await ctx.db.query<Write & PrLink>(
					`UPDATE intent SET title = coalesce($2, title), description = coalesce($3, description),
				   goal = coalesce($4, goal), research = coalesce($5, research),
				   position = coalesce($6, position),
				   branch = CASE WHEN $7::boolean THEN $8::text ELSE branch END,
				   pr_number = CASE WHEN $9::boolean THEN $10::int ELSE pr_number END,
				   updated_at = now()
				 WHERE id = $1
				 RETURNING id, state, ${TXID}, delegate_to`,
					[
						id,
						i.title ?? null,
						i.description ?? null,
						i.goal ?? null,
						i.research ?? null,
						i.position ?? null,
						i.branch !== undefined,
						i.branch ?? null,
						i.pr_number !== undefined,
						i.pr_number ?? null
					]
				);
				if (!w) throw new OpError(404, 'not_found');
				if (!i.pr_number) return { id: w.id, txid: w.txid };
				const moved = await prOpened(ctx, id, i.pr_number, w);
				return { id: w.id, txid: moved?.txid ?? w.txid };
			});
		}
	}),
	defineOp({
		name: 'intent.move',
		kind: 'mutation',
		description:
			'Move an intent to another state. Only Live assigns merged, proposal, shipping or live through verified snapshots. Writes a "state" record to its trace; give why to say the reason. Leaving idea for anything but archived needs the intent defined: research, a goal with a non-empty "## First principles" section (what it cuts, unifies and rebuilds from verified ground), at least one referenced gate (written as a failing test first) and at least one todo; otherwise it fails with not_defined naming what is missing. Moved to defined by the session that holds its claim, it goes on to working; that session must list the files it will touch in a "## Touches" section of the goal. Use intent.overlaps for advisory coordination. Shared files never reserve work.',
		input: z.object({
			intent: intentKey,
			state,
			why: z.string().trim().max(200).optional(),
			position: z.number().optional()
		}),
		run: async (ctx, i) => {
			return editing(ctx, i.intent, async (ctx, id) => {
				assertManualState(i.state);
				const before = await defined(ctx, id);
				if (before.state !== i.state) await assertRevisionEditable(ctx, id);
				// Its commit is in the verified tree, so the next release waits for it and needs its card.
				if (i.state === 'archived' && isAgent(ctx.user) && (await mustContain(ctx, id)))
					throw new OpError(
						403,
						'person_only: a commit of it is verified and not live yet, and the next release waits for it. Repair it, or a person archives it'
					);
				// An idea becomes defined only with research, a goal that says how first principles apply,
				// written gates and todos (G-10, G-11, I-37).
				if (before.state === 'idea' && i.state !== 'idea' && i.state !== 'archived') {
					const missing = missingOf(before);
					if (missing.length) throw new OpError(400, `not_defined: missing ${missing.join(', ')}`);
					if (!touchesOf(before.goal).length && (await holds(ctx, id)))
						throw new OpError(
							400,
							'not_defined: missing a ## Touches section listing the files it will touch'
						);
				}
				const t = await applyMove(ctx, id, before.state, i.state, i.why, i.position);
				if (!t) throw new OpError(400, 'conflict: the intent moved meanwhile; read it again');
				if (before.state === i.state) return t;
				// I-58: the session that defined what it holds builds on; Define is for being defined.
				if (i.state !== 'defined' || !(await holds(ctx, id))) return { id, txid: t.txid };
				const on = await moveIntent(ctx, id, 'defined', 'working', 'Defined by its claim holder');
				return { id, txid: (on ?? t).txid };
			});
		}
	})
];
