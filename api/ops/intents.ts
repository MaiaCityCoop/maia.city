import { GATE_BASELINE } from './gate-columns';
import * as z from 'zod';
import { GATE_OBLIGATION, VERIFIED_READING, PASSED_READING } from './gate-library';
import {
	BUILDING,
	HOLDABLE,
	IS_OPEN,
	type IntentState,
	STATE_IS,
	STATE_IN
} from '../intent-lifecycle';
import { intentKey, intentId } from './intent-edit';
import { TRACE_COLUMNS } from './trace';
import { defineOp, type OpContext, one } from './registry';
import { UNMET, waitsOf } from './needs';
import { checksOf, PROOFS } from './intent-checks';
import {
	COLUMN_FIELDS,
	DELEGATE,
	DELIVERY_FROM,
	OPEN_WORK,
	PHASE_SINCE,
	UNOBSERVED,
	QUESTION,
	REVISION_FIELDS,
	REVISION_FROM,
	type Revision
} from './delivery';
import { offsetOf, paged, PAGING } from './page';
import { taskState, underWay } from '../shared';
import { questionOf } from './questions';
import { reviewView } from './reviews';
import { SHORT_SESSION, taskOf, tasksOf, taskView } from './tasks';
import { names, overlapping, touchesOf } from '../overlaps';

/** I-162: how many free intents of each kind (delegated to Claude, other) intent.queue returns. */
const QUEUE_EACH = 20;
type QueueRow = {
	id: string;
	name: string;
	title: string;
	state: string;
	delegate_to: string | null;
};

/** Every write returns the id of its transaction, so clients can wait until it has synced. */
interface Intent extends Revision {
	delivery_base: { verified: string; runner: string; snapshot: string | null } | null;
	id: string;
	seq: number;
	title: string;
	description: string;
	goal: string;
	research: string;
	state: IntentState;
	position: number;
	branch: string | null;
	pr_number: number | null;
	created_at: string;
	updated_at: string;
	state_since: string;
}

/** I-8: held claims for the board. No now() in a live query: the client compares expires_at. */
export const CLAIMS_SQL = `SELECT intent_id, agent, actor, claimed_at, expires_at FROM claim
	WHERE holder IS NOT NULL`;
const PROGRESS_FROM = `${REVISION_FROM}
 LEFT JOIN delivery.stream stream ON true
 LEFT JOIN delivery.snapshot j ON j.id=d.verified_snapshot AND d.state='verified'
   AND (f.head_sha IS NULL OR f.head_sha=d.head)
 LEFT JOIN delivery.policy p ON p.digest=j.policy`;
// Each obligation binds the full definition, mount and baseline. Only this revision's
// conflict-free verified snapshot can supply a green result, for one exact version: the intent's
// open proposal for the gate, else the version in force (a retired gate has none). A check in force
// needs a signed key of the stream's current policy. A check the intent itself changes (I-487) comes
// into force only with its release, so the pass of exactly its own version counts before and after
// that, until another version replaces it.
// One count, compared outside it: Neon Realtime refuses the same test nested in a CASE.
const OWN_GREEN = `(j.id IS NOT NULL AND (SELECT count(*)
 ${GATE_OBLIGATION}
 ${VERIFIED_READING}
 LEFT JOIN gate_change gc ON gc.intent_id=i.id AND gc.gate_id=gd.gate_id
 WHERE gd.gate_id=g.id AND gd.def_hash=CASE WHEN gc.gate_id IS NOT NULL AND gc.applied_at IS NULL
  THEN gc.def_hash WHEN g.state<>'retired' THEN g.def_hash END
 AND (gc.def_hash=gd.def_hash OR (j.policy=stream.policy AND j.runner_sha=stream.runner
  AND o.key=ANY(p.required))) AND ${PASSED_READING})=1)`;
const COUNTS = `(SELECT count(*)::int FROM ref r JOIN gate g ON g.id = r.to_id
				          WHERE r.from_id = i.id AND r.rel = 'requires') AS gates,
				        (SELECT count(*)::int FROM ref r JOIN gate g ON g.id = r.to_id
				          WHERE r.from_id = i.id AND r.rel = 'requires' AND ${OWN_GREEN}) AS green,
				        (SELECT count(*)::int FROM ref r JOIN todo t ON t.id = r.to_id
				          WHERE r.from_id = i.id AND r.rel = 'todo') AS todos,
				        (SELECT count(*)::int FROM ref r JOIN todo t ON t.id = r.to_id
				          WHERE r.from_id = i.id AND r.rel = 'todo' AND t.done) AS done`;
export const BOARD_SQL = `SELECT i.id, i.seq, i.title, i.description, i.state, i.position, i.branch, i.pr_number,
i.updated_at, i.state_since, ${DELEGATE}, ${QUESTION} AS needs_decision,
${REVISION_FIELDS}, ${COLUMN_FIELDS}, ${PHASE_SINCE},
(SELECT json_agg(json_build_object('name','I-' || x.seq,'level',n.level,'state',x.state) ORDER BY x.seq)
 FROM intent_need n JOIN intent x ON x.id=n.need_id
 WHERE n.intent_id=i.id AND ${STATE_IN('i.state', HOLDABLE)} AND ${UNMET}) AS waits,
(SELECT row_to_json(c) FROM (SELECT ${COUNTS}) c) AS progress
${PROGRESS_FROM} WHERE ${IS_OPEN('i.state')} ORDER BY i.position,i.seq`;
// Return revision and detail gates from the same statement snapshot.
const DETAIL_GATES = `(SELECT coalesce(json_agg(detail),'[]') FROM (SELECT g.id, 'G-' || g.seq AS name, g.title, g.description, g.runner, g.spec, g.rule,
g.strength, g.scope, g.state, ${GATE_BASELINE},
(SELECT s.name FROM skill s WHERE s.id = g.skill_id) AS skill,
EXISTS (SELECT 1 FROM ref r WHERE r.from_id = i.id AND r.rel = 'requires' AND r.to_id = g.id) AS required,
CASE WHEN ${OWN_GREEN} THEN true END AS pass
FROM gate g
WHERE (g.scope = 'global' AND g.state = 'active')
OR g.id IN (SELECT to_id FROM ref WHERE from_id = i.id AND rel = 'requires')
ORDER BY g.scope DESC, g.seq) detail) AS gates`;

/** I-181: every column of an intent row, named (no SELECT *). */
const DELEGATION = `${DELEGATE}, CASE WHEN ${OPEN_WORK} THEN i.delegated_at END AS delegated_at`;
const INTENT_ROW = `i.id, i.seq, i.title, i.description, i.goal, i.research, i.state, i.position, i.branch, i.pr_number, i.created_by, i.created_at, i.updated_at, i.state_since, i.merge_sha, ${DELEGATION}, ${QUESTION} AS needs_decision`;

/** I-192: the artifacts a record links to (an intent's, a trace record's): files and links only. */
const REFERENCED = (
	FROM: '$1' | 't.id'
) => `SELECT s.id, s.kind, s.title, s.note, s.url, s.blob_hash, x.position
	 FROM ref x JOIN artifact s ON s.id = x.to_id
	 WHERE x.from_id = ${FROM} AND x.rel = 'artifact'`;

type Overlap = { intent: string; title: string; state: string; paths: string[]; named: boolean };

/** I-62: where this goal's file list meets the lists of intents in defined or working. */
async function overlapsOf(ctx: OpContext, id: string, goal: string) {
	const mine = touchesOf(goal);
	if (!mine.length) return { touches: mine, overlaps: [] as Overlap[] };
	const others = await ctx.db.query<{ name: string; title: string; state: string; goal: string }>(
		`SELECT 'I-' || i.seq AS name, i.title, i.state, i.goal ${DELIVERY_FROM}
		 WHERE i.id <> $1 AND ${STATE_IN('i.state', BUILDING)} AND ${UNOBSERVED} ORDER BY i.seq`,
		[id]
	);
	const overlaps = others
		.map((o) => ({
			intent: o.name,
			title: o.title,
			state: o.state,
			paths: overlapping(mine, touchesOf(o.goal)),
			named: names(goal, o.name)
		}))
		.filter((o) => o.paths.length);
	return { touches: mine, overlaps };
}

export async function intentDetail(ctx: OpContext, id: string) {
	const intent = await one(
		ctx.db.query<Intent & { gates: { required: boolean }[]; revision_review: string | null }>(
			`SELECT ${INTENT_ROW}, ${REVISION_FIELDS}, ${COLUMN_FIELDS},
 (SELECT json_build_object('verified',s.verified,'runner',s.runner,'snapshot',
   (SELECT max(j.id)::text FROM delivery.snapshot j WHERE j.state='green' AND j.candidate=s.verified))
  FROM delivery.stream s) AS delivery_base,
 (SELECT coalesce(v.refreshed_review,v.review) FROM delivery.change v WHERE v.id=d.id
 AND d.verified_snapshot IS NOT NULL AND d.phase IN ('verifying','ready to sign')) AS revision_review,
 ${DETAIL_GATES} ${PROGRESS_FROM} WHERE i.id = $1`,
			[id]
		)
	);
	const [todos, artifacts, trace, [claim], referenced_by, task, asked, review, checks] =
		await Promise.all([
			ctx.db.query(
				`SELECT t.id, t.title, t.done, t.dropped, ${PROOFS} FROM ref r JOIN todo t ON t.id = r.to_id
					 WHERE r.from_id = $1 AND r.rel = 'todo' ORDER BY r.position`,
				[id]
			),
			ctx.db.query(
				`SELECT s.id, s.kind, s.title, s.note, s.url, s.blob_hash,
					        b.size::int AS blob_size, b.content_type AS blob_type
					 FROM (${REFERENCED('$1')}) s LEFT JOIN blob b ON b.hash = s.blob_hash ORDER BY s.position`,
				[id]
			),
			ctx.db.query(
				`SELECT ${TRACE_COLUMNS},
					        coalesce((SELECT json_agg(json_build_object('id', s.id, 'kind', s.kind, 'title', s.title,
					                    'note', s.note, 'url', s.url, 'blob_hash', s.blob_hash) ORDER BY s.position)
					                  FROM (${REFERENCED('t.id')}) s), '[]') AS artifacts
					 FROM ref r JOIN trace t ON t.id = r.from_id
					 WHERE r.to_id = $1 AND r.rel = 'about' ORDER BY t.at DESC, t.seq DESC LIMIT 500`,
				[id]
			),
			// I-8: who holds the intent now (a lapsed lease holds nothing).
			ctx.db.query(
				`SELECT ${SHORT_SESSION('holder')} AS session, agent, actor, token::int AS token, claimed_at, expires_at
					 FROM claim WHERE intent_id = $1 AND holder IS NOT NULL AND expires_at > now()`,
				[id]
			),
			// I-88, I-192: the other side of an about link: intents that name this one, directly or
			// in one of their trace records.
			ctx.db.query(
				`SELECT DISTINCT i.id, 'I-' || i.seq AS name, i.title, i.seq FROM ref r
					 JOIN intent i ON i.id = r.from_id
					   OR i.id IN (SELECT a.to_id FROM ref a WHERE a.from_id = r.from_id AND a.rel = 'about')
					 WHERE r.to_id = $1 AND r.rel = 'about' AND i.id <> $1 ORDER BY i.seq`,
				[id]
			),
			taskOf(ctx, id),
			questionOf(ctx, id),
			reviewView(ctx, id),
			checksOf(ctx, id)
		]);
	return {
		...intent,
		name: `I-${intent.seq}`,
		claim: claim ?? null,
		// I-459: who has it, in A2A's states.
		task: taskView(task),
		// Who asked the open question, and the answers they suggest.
		asked,
		// I-462: its review: the exact head, the builder's answers, the findings and earlier rounds.
		review,
		todos,
		artifacts,
		trace,
		referenced_by,
		checks
	};
}

export const intentOps = [
	defineOp({
		name: 'intent.list',
		kind: 'query',
		description:
			'All intents that are not archived, ordered by position, with how many gates each references, whether it is delegated (delegate_to, delegated_at), the question it waits on a person for (needs_decision) and who holds its claim (claim_agent, claim_actor, claimed_at, claim_expires_at). Pass archived: true for the archived ones instead.' +
			PAGING(100),
		input: z.object({ archived: z.boolean().optional(), ...paged(500, 500) }),
		run: (ctx, { archived, limit, cursor }) =>
			ctx.db.query(
				`SELECT i.id, 'I-' || i.seq AS name, i.title, i.description, i.state, i.position, i.branch,
				        i.pr_number, i.state_since, ${DELEGATION}, ${QUESTION} AS needs_decision,
				        (SELECT count(*)::int FROM ref r WHERE r.from_id = i.id AND r.rel = 'requires') AS gates,
				        c.agent AS claim_agent, c.actor AS claim_actor, c.claimed_at, c.expires_at AS claim_expires_at, ${REVISION_FIELDS}
				 ${REVISION_FROM}
				 LEFT JOIN claim c ON c.intent_id = i.id AND c.holder IS NOT NULL AND c.expires_at > now()
				 WHERE (${STATE_IS('i.state', 'archived')}) = $1 ORDER BY i.position, i.seq LIMIT $2 OFFSET $3`,
				[archived ?? false, limit, offsetOf(cursor)]
			)
	}),
	defineOp({
		name: 'intent.queue',
		kind: 'query',
		description:
			"The manual work queue (I-162): the free intents, unlanded, unclaimed, with no PR, admitted revision or open question, at most 20 delegated to Claude and 20 others, each with only id, name, title, state, delegate_to and the intents it still waits for (needs: its intent.needs not yet at their level, I-260); pending, all of those together; and with intent, that one intent's state and pr_number (held). Small whatever the board's size: the maia mod's $.mcp.call refuses a result over the engine's tool-result limit, which intent.list passed at 149 intents.",
		input: z.object({ intent: z.uuid().optional() }),
		run: async (ctx, { intent }) => {
			const rows = await ctx.db.query<QueueRow & { rank: number }>(
				`SELECT * FROM (
				   SELECT i.id, 'I-' || i.seq AS name, i.title, i.state, i.delegate_to,
				          row_number() OVER (PARTITION BY i.delegate_to IS NOT DISTINCT FROM 'claude'
				                             ORDER BY i.position, i.seq) AS rank
				   FROM intent i
				   WHERE ${STATE_IN('i.state', HOLDABLE)} AND i.pr_number IS NULL
				     AND NOT EXISTS (SELECT 1 FROM delivery.change d WHERE d.intent=i.id AND d.state<>'superseded')
                     AND i.needs_decision IS NULL
				     AND NOT EXISTS (SELECT 1 FROM claim c WHERE c.intent_id = i.id
				                     AND c.holder IS NOT NULL AND c.expires_at > now())
				 ) q WHERE q.rank <= $1 ORDER BY q.rank, q.name`,
				[QUEUE_EACH]
			);
			// I-260: each with what it still waits for, from its needs (intent.needs).
			const waits = await waitsOf(
				ctx,
				rows.map((r) => r.id)
			);
			// I-459: what an agent already has is not free.
			const taken = new Set(
				(
					await tasksOf(
						ctx,
						rows.map((r) => r.id)
					)
				)
					.filter((t) => underWay(taskState(t)))
					.map((t) => t.intent_id)
			);
			const intents = rows
				.filter((r) => !taken.has(r.id))
				.map(({ rank: _rank, ...r }) => ({
					...r,
					needs: (waits.get(r.id) ?? []).map((w) => w.name)
				}));
			const pending = [...new Set(intents.flatMap((i) => i.needs))];
			const [held] = intent
				? await ctx.db.query<{ id: string; name: string; state: string; pr_number: number | null }>(
						`SELECT id, 'I-' || seq AS name, state, pr_number::int AS pr_number FROM intent WHERE id = $1`,
						[intent]
					)
				: [];
			return { intents, pending, ...(intent && { held: held ?? null }) };
		}
	}),
	defineOp({
		name: 'intent.live',
		kind: 'query',
		description: 'A live subscription to the intent board for the browser.',
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: BOARD_SQL, params: [] })
	}),
	// I-87: the same counts as the board, for callers without a subscription.
	defineOp({
		name: 'intent.progress',
		kind: 'query',
		description:
			"Each open intent's progress counts by id: its own gates, how many of them are green (verified snapshot evidence for that revision and policy), its todos and how many are done. The board draws them with the same rule as the detail page.",
		input: z.object({}),
		run: async (ctx) => {
			const rows = await ctx.db.query<{
				id: string;
				gates: number;
				green: number;
				todos: number;
				done: number;
			}>(`SELECT i.id, ${COUNTS} ${PROGRESS_FROM} WHERE ${IS_OPEN('i.state')}`);
			return Object.fromEntries(rows.map(({ id, ...c }) => [id, c]));
		}
	}),
	defineOp({
		name: 'intent.get',
		kind: 'query',
		description:
			'One intent with everything it references: todos, artifacts, trace (newest first), its own gates and the global gates. Use delivery_base.verified for new work. Its snapshot identifies the Git ref and runner is the trusted main revision. For verified unsigned work, revision_review is the current digest for intent.submit refresh_review.',
		input: z.object({ intent: intentKey }),
		run: async (ctx, { intent }) => intentDetail(ctx, await intentId(ctx, intent))
	}),
	defineOp({
		name: 'intent.overlaps',
		kind: 'query',
		description:
			"The files an intent's goal says it will touch (## Touches) and the intents in defined or working whose lists overlap them, with the paths and whether the goal names them (I-62). Read it before defining.",
		input: z.object({ intent: intentKey }),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			const row = await one(
				ctx.db.query<{ goal: string }>('SELECT goal FROM intent WHERE id = $1', [id])
			);
			return overlapsOf(ctx, id, row.goal);
		}
	})
];
