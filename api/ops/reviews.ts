// I-462: the facts behind a finished intent: READY and its review.
// Each is one trace record with a named fact in its data. No op lets a caller write that data, so a
// sentence in a trace never counts. The records are read here, by every op and by the board's feed.
import { IS_HOLDABLE } from '../intent-lifecycle';
import { type DeliveryFacts, ROUNDS, reviewStep, reviewText, type ReviewFacts } from '../shared';
import type { OpContext } from './registry';
import { LANE } from './delivery-time';
import { UNMET } from './needs';
import { SHORT_SESSION } from './tasks';

/** The record t about intent i that carries this fact. */
const FACT = (t: string, fact: string) =>
	`ref r_${t} JOIN trace ${t} ON ${t}.id = r_${t}.from_id WHERE r_${t}.to_id = i.id AND r_${t}.rel = 'about'
 AND ${t}.data->>'fact' = '${fact}'`;
const OF_READY = (t: string) => `AND ${t}.data->>'of' = s.id::text ORDER BY ${t}.seq DESC LIMIT 1`;

/** A change to the checks that its owner has not signed yet. */
const UNSIGNED = `EXISTS (SELECT 1 FROM gate_change gc WHERE gc.intent_id = i.id AND gc.applied_at IS NULL)`;

/** One row per open intent that said READY, its newest. A live query: no clock, no view. Everything a card says
 * about it follows from these records (api/shared/review.ts), and no state is stored beside them. */
export const REVIEWS_SQL = `SELECT i.id AS intent_id, 'I-' || i.seq AS intent, s.id AS ready, s.data->>'head' AS head,
 (s.data->>'round')::int AS round, s.at AS ready_at, ${SHORT_SESSION('s.session')} AS builder,
 (SELECT json_build_object('id', v.id, 'result', v.data->>'verdict', 'at', v.at, 'session', ${SHORT_SESSION('v.session')})
  FROM ${FACT('v', 'review')} ${OF_READY('v')}) AS verdict,
 (SELECT json_build_object('error', o.error, 'sent_at', o.sent_at, 'asked_at', o.parked_at)
  FROM forge_outbox o WHERE o.key = 'review:' || s.id) AS reviewer,
 (SELECT json_build_object('how', CASE b.kind WHEN 'letter' THEN 'tell' ELSE 'start' END, 'at', b.created_at,
   'heard', (SELECT max(h.at) FROM ref rh JOIN trace h ON h.id = rh.from_id
    WHERE rh.to_id = i.id AND rh.rel = 'about' AND h.session = s.session))
  FROM forge_outbox b WHERE b.kind IN ('start', 'letter') AND b.body->>'of' = s.id::text
  ORDER BY b.seq DESC LIMIT 1) AS back,
 i.needs_decision AS question, ${UNSIGNED} AS gates, f.head_sha,
 (SELECT count(*)::int FROM ref rt JOIN todo d ON d.id = rt.to_id
  WHERE rt.from_id = i.id AND rt.rel = 'todo' AND NOT d.done) AS todos
 FROM intent i JOIN ref a ON a.to_id = i.id AND a.rel = 'about' JOIN trace s ON s.id = a.from_id
 LEFT JOIN pr_facts f ON f.pr_number = i.pr_number
 WHERE ${IS_HOLDABLE('i.state')} AND s.data->>'fact' = 'ready'
  AND NOT EXISTS (SELECT 1 FROM ${FACT('n', 'ready')} AND n.seq > s.seq)
 ORDER BY s.seq`;

const REVIEW_COLUMNS = `q.intent_id, q.intent, q.ready, q.head, q.round, q.ready_at, q.builder, q.verdict, q.reviewer,
 q.back, q.question, q.todos, q.gates, q.head_sha`;

/** With what only live reads: the revision, the branch and what GitHub last said of the PR. */
export type Standing = ReviewFacts & {
	branch: string;
	pr_number: number;
	/** The whole ids, for live's own letters. Whoever reads the board sees the short ones. */
	builder_session: string | null;
	reviewer_session: string | null;
	revision: string | null;
	revision_state: string | null;
	revision_head: string | null;
	/** What the delivery itself does now, as the board's card carries it. */
	lane: DeliveryFacts;
	/** The intents it needs first, as the board's card carries them. */
	waits: { name: string; level: string; state: string }[] | null;
	/** GitHub's last word lets live submit: open, no draft, into main, nothing refused. */
	pr_open: boolean;
};

export const standings = (ctx: OpContext, ids: string[] | null = null) =>
	ctx.db.query<Standing>(
		`SELECT ${REVIEW_COLUMNS}, i.branch, i.pr_number::int AS pr_number,
		  (SELECT session FROM trace WHERE id = q.ready) AS builder_session,
		  (SELECT session FROM trace WHERE id = (q.verdict->>'id')::uuid) AS reviewer_session,
		  c.id::text AS revision,
		  c.state AS revision_state, c.head AS revision_head,
		  (SELECT json_agg(json_build_object('name', 'I-' || x.seq, 'level', n.level, 'state', x.state) ORDER BY x.seq)
		   FROM intent_need n JOIN intent x ON x.id = n.need_id WHERE n.intent_id = i.id AND ${UNMET}) AS waits,
		  ${LANE} AS lane,
		  coalesce(f.facts->>'base' = 'main' AND f.facts->>'draft' IS DISTINCT FROM 'true'
		   AND f.facts->>'changes_requested' IS DISTINCT FROM 'true' AND f.facts->>'queued' = 'false', false) AS pr_open
		 FROM (${REVIEWS_SQL}) q JOIN intent i ON i.id = q.intent_id
		 LEFT JOIN pr_facts f ON f.pr_number = i.pr_number
		 LEFT JOIN delivery.change c ON c.intent = q.intent_id AND c.state <> 'superseded'
		 WHERE $1::uuid[] IS NULL OR q.intent_id = ANY($1::uuid[])`,
		[ids]
	);
export const standingOf = async (ctx: OpContext, id: string): Promise<Standing | null> =>
	(await standings(ctx, [id]))[0] ?? null;

/** The person's decision the starts of this intent rest on. Null: none covers it. */
export type Cover = { agent: string; place: string | null };
export async function coverOf(ctx: OpContext, id: string): Promise<Cover | null> {
	const rows = await ctx.db.query<
		Cover & { error: string | null; person: boolean; stopped: boolean }
	>(
		`SELECT o.body->>'agent' AS agent, o.task AS place, o.error, coalesce(o.body->>'purpose', 'build') = 'build' AS person,
		  EXISTS (${ANSWERED('o.created_at', "AND d.data->>'decision' = $2")}) AS stopped
		 FROM forge_outbox o WHERE o.kind IN ('start', 'tell') AND o.body->>'intent' = $1::uuid::text
		 ORDER BY o.seq DESC`,
		[id, STOP]
	);
	const decided = rows.find((r) => r.person);
	const over = /^(withdrawn|refused)/.test(decided?.error ?? '');
	if (!decided || over || decided.stopped || rows[0]?.error?.startsWith('withdrawn')) return null;
	return { agent: decided.agent, place: decided.place };
}

/** The answer that ends it. Any other answer opens three more rounds. */
export const STOP = 'Stop here';
export const GO_ON = 'Three more rounds';

/** A person's answer to live's own question about the rounds of intent $1, given after a moment. */
const ANSWERED = (
	AFTER: string,
	MORE = ''
) => `SELECT 1 FROM ref rd JOIN trace d ON d.id = rd.from_id
 JOIN trace q ON q.id::text = d.data->>'to' WHERE rd.to_id = $1::uuid AND rd.rel = 'about'
 AND d.data ? 'decision' AND q.data->>'fact' = 'rounds' AND d.at > ${AFTER} ${MORE}`;

/** The READYs said since a person last decided about this intent, the newest one included. */
export async function roundsOf(ctx: OpContext, id: string) {
	const [row] = await ctx.db.query<{ used: number; stopped: boolean }>(
		`WITH said AS (SELECT s.at FROM ref a JOIN trace s ON s.id = a.from_id
		  WHERE a.to_id = $1::uuid AND a.rel = 'about' AND s.data->>'fact' = 'ready'
		   AND NOT EXISTS (${ANSWERED('s.at')})
		   AND NOT EXISTS (SELECT 1 FROM forge_outbox o WHERE o.kind IN ('start', 'tell')
		    AND o.body->>'intent' = $1::uuid::text AND coalesce(o.body->>'purpose', 'build') = 'build' AND o.created_at > s.at)),
		 last AS (SELECT d.data->>'decision' AS said, d.at FROM ref rd JOIN trace d ON d.id = rd.from_id
		  JOIN trace q ON q.id::text = d.data->>'to' WHERE rd.to_id = $1::uuid AND rd.rel = 'about'
		   AND q.data->>'fact' = 'rounds' ORDER BY d.seq DESC LIMIT 1)
		 SELECT (SELECT count(*)::int FROM said) AS used,
		  coalesce((SELECT said = $2 AND NOT EXISTS (SELECT 1 FROM forge_outbox o WHERE o.kind IN ('start', 'tell')
		    AND o.body->>'intent' = $1::uuid::text AND o.created_at > last.at) FROM last), false) AS stopped`,
		[id, STOP]
	);
	return { ...row!, over: row!.used >= ROUNDS };
}

/** Why live's own verification sent this commit back, from its snapshot. Null: it did not. */
export async function redOf(ctx: OpContext, r: Standing): Promise<string | null> {
	if (r.revision_head !== r.head) return null;
	if (r.revision_state === 'conflict')
		return 'It conflicts with what was verified meanwhile. Merge the newest verified commit into the branch and say READY for the result.';
	if (r.revision_state !== 'failed') return null;
	const [red] = await ctx.db.query<{ snapshot: string; checks: string[] | null }>(
		`SELECT j.id::text AS snapshot, (SELECT array_agg(DISTINCT o.location) FROM jsonb_each(j.verdicts) e
		  JOIN delivery.obligation o ON o.key = e.key WHERE e.value = 'false') AS checks
		 FROM delivery.snapshot j WHERE $1::bigint = ANY(j.members) ORDER BY j.id DESC LIMIT 1`,
		[r.revision]
	);
	const named = red?.checks?.length ? ` Failed: ${red.checks.slice(0, 20).join(', ')}.` : '';
	return `Verification S-${red?.snapshot ?? '?'} was red.${named}`;
}

/** What the intent page and an agent read: the step in words, the answers and the findings. */
export async function reviewView(ctx: OpContext, id: string) {
	const r = await standingOf(ctx, id);
	if (!r) return null;
	const said = await ctx.db.query<{
		id: string;
		answers: Record<string, string> | null;
		summary: string;
	}>(`SELECT id, data->'answers' AS answers, summary FROM trace WHERE id = ANY($1::uuid[])`, [
		[r.ready, r.verdict?.id].filter(Boolean)
	]);
	const earlier = await ctx.db.query<{ head: string; verdict: string; summary: string }>(
		`SELECT t.data->>'head' AS head, t.data->>'verdict' AS verdict, t.summary FROM ref a
		 JOIN trace t ON t.id = a.from_id WHERE a.to_id = $1 AND a.rel = 'about'
		  AND t.data->>'fact' = 'review' AND t.data->>'of' <> $2 ORDER BY t.seq DESC LIMIT 3`,
		[id, r.ready]
	);
	const text = new Map(said.map((s) => [s.id, s]));
	return {
		step: reviewStep(r, r),
		says: reviewText(r, r),
		head: r.head,
		round: r.round,
		answers: text.get(r.ready)?.answers ?? {},
		findings:
			r.verdict?.result === 'findings'
				? (text.get(r.verdict.id)?.summary ?? '')
				: await redOf(ctx, r),
		/** What earlier rounds said, newest first: a repaired commit is checked against it. */
		earlier
	};
}
