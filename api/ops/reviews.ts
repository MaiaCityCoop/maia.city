// I-462: the facts behind a finished intent: READY and its review.
// Each is one trace record with a named fact in its data. No op lets a caller write that data, so a
// sentence in a trace never counts. The records are read here, by every op and by the board's feed.
import { IS_HOLDABLE } from '../intent-lifecycle';
import { type Beside, nextStep, type ReviewFacts } from '../shared';
import type { OpContext } from './registry';
import { UNMET } from './needs';
import { BRAKE_SQL } from './start-brake';
import { REPOSITORY } from '../urls';

const runUrl = (run: string | null) => `https://github.com/${REPOSITORY}/actions/runs/${run}`;

/** The record t about intent i that carries this fact. */
const FACT = (t: string, fact: string) =>
	`ref r_${t} JOIN trace ${t} ON ${t}.id = r_${t}.from_id WHERE r_${t}.to_id = i.id AND r_${t}.rel = 'about'
 AND ${t}.data->>'fact' = '${fact}'`;
const OF_READY = (t: string) => `AND ${t}.data->>'of' = s.id::text ORDER BY ${t}.seq DESC LIMIT 1`;

/** What came after READY s, in one look at the intent's own records. */
const MARKS = `(SELECT json_build_object(
 'voided', coalesce(max(w.seq) FILTER (WHERE w.data->>'fact' IN ('taken', 'stop')) > s.seq, false),
 'reopened', coalesce(max(w.seq) FILTER (WHERE w.data->>'fact' = 'go') > s.seq, false),
 'submitted', coalesce(bool_or(w.data->>'fact' = 'submitted' AND w.data->>'of' = s.id::text), false))
 FROM ref r_w JOIN trace w ON w.id = r_w.from_id WHERE r_w.to_id = i.id AND r_w.rel = 'about')`;

/** One row per open intent that said READY, its newest: older ones and their verdicts are void. A live
 * query: no clock, no view. What happens next follows from this row alone (nextStep in
 * api/shared/review.ts), and no state is stored beside the records. */
export const REVIEWS_SQL = `SELECT i.id AS intent_id, 'I-' || i.seq AS intent, s.id AS ready, s.data->>'head' AS head,
 (s.data->>'round')::int AS round, s.at AS ready_at,
 (s.session IS NULL OR EXISTS (SELECT 1 FROM forge_outbox e WHERE e.kind = 'start'
  AND (e.body->>'session' = s.session OR coalesce(e.body->'sessions', '[]') ? s.session))) AS ended,
 (SELECT json_build_object('id', v.id, 'result', v.data->>'verdict', 'at', v.at)
  FROM ${FACT('v', 'review')} ${OF_READY('v')}) AS verdict,
 (SELECT json_build_object('error', o.error, 'sent_at', o.sent_at, 'asked_at', o.parked_at, 'at', o.created_at)
  FROM forge_outbox o WHERE o.kind = 'review' AND o.body->>'of' = s.id::text ORDER BY o.seq DESC LIMIT 1) AS reviewer,
 (SELECT json_build_object('how', CASE b.kind WHEN 'start' THEN 'start' ELSE 'tell' END, 'at', b.created_at,
   'error', b.error, 'sent_at', b.sent_at, 'asked_at', b.parked_at, 'held', coalesce(c.holder = b.body->>'session', false),
   'claimed_at', CASE WHEN c.holder IS NULL OR c.holder = b.body->>'session' THEN c.claimed_at END, 'expires_at', c.expires_at,
   'heard', (SELECT max(h.at) FROM ref rh JOIN trace h ON h.id = rh.from_id
    WHERE rh.to_id = i.id AND rh.rel = 'about' AND h.session = b.body->>'session'))
  FROM forge_outbox b WHERE b.kind IN ('start', 'tell', 'letter') AND b.body->>'of' = s.id::text
  ORDER BY b.seq DESC LIMIT 1) AS back,
 (SELECT json_build_object('how', d.data->>'fact', 'to', d.data->>'to', 'at', d.at) FROM ref r_d JOIN trace d
  ON d.id = r_d.from_id WHERE r_d.to_id = i.id AND r_d.rel = 'about'
  AND d.data->>'fact' IN ('given', 'taken', 'go', 'stop') ORDER BY d.seq DESC LIMIT 1) AS decided,
 (SELECT CASE WHEN p.data->>'fact' IN ('taken', 'stop') THEN json_build_object('how', p.data->>'fact', 'at', p.at) END
  FROM ref r_p JOIN trace p ON p.id = r_p.from_id WHERE r_p.to_id = i.id AND r_p.rel = 'about'
  AND (p.data->>'fact' IN ('go', 'stop') OR p.data->>'by' = 'person' AND p.data->>'of' IS NOT NULL
   AND p.data->>'fact' IN ('given', 'taken')) ORDER BY p.seq DESC LIMIT 1) AS hold,
 ${MARKS} AS marks,
 (SELECT h.data->>'why' FROM ${FACT('h', 'refused')} ${OF_READY('h')}) AS refused,
 i.needs_decision AS question,
 CASE WHEN c.holder IS NOT NULL THEN c.expires_at END AS claimed_until,
 EXISTS (SELECT 1 FROM (${BRAKE_SQL}) k WHERE k."on") AS brake,
 CASE WHEN f.pr_number IS NOT NULL THEN json_build_object('head', f.head_sha, 'base', f.facts->>'base',
  'draft', coalesce(f.facts->>'draft' = 'true', false), 'queued', coalesce(f.facts->>'queued' = 'true', false),
  'changes_requested', coalesce(f.facts->>'changes_requested' = 'true', false)) END AS pr,
 (SELECT count(*)::int FROM ref rt JOIN todo d ON d.id = rt.to_id
  WHERE rt.from_id = i.id AND rt.rel = 'todo' AND NOT d.done) AS todos
 FROM intent i JOIN ref a ON a.to_id = i.id AND a.rel = 'about' JOIN trace s ON s.id = a.from_id
 LEFT JOIN pr_facts f ON f.pr_number = i.pr_number LEFT JOIN claim c ON c.intent_id = i.id
 WHERE ${IS_HOLDABLE('i.state')} AND s.data->>'fact' = 'ready'
  AND NOT EXISTS (SELECT 1 FROM ${FACT('n', 'ready')} AND n.seq > s.seq)
 ORDER BY s.seq`;

const REVIEW_COLUMNS = `q.intent_id, q.intent, q.ready, q.head, q.round, q.ready_at, q.ended, q.verdict, q.reviewer,
 q.back, q.decided, q.hold, q.marks, q.refused, q.question, q.claimed_until, q.brake, q.pr, q.todos`;

/** With what only live reads: the revision, the branch and whole session ids. */
export type Standing = ReviewFacts &
	Required<Beside> & {
		branch: string;
		pr_number: number;
		/** For live's own letters. Nobody else reads a whole session id. */
		builder_session: string | null;
		revision: string | null;
		/** Why live refused the revision (I-484). */
		revision_reason: string | null;
	};

export const standings = (ctx: OpContext, ids: string[] | null = null) =>
	ctx.db.query<Standing>(
		`SELECT ${REVIEW_COLUMNS}, i.branch, i.pr_number::int AS pr_number,
		  (SELECT session FROM trace WHERE id = q.ready) AS builder_session,
		  c.id::text AS revision, c.state AS revision_state, c.head AS revision_head, c.phase,
		  c.reason AS revision_reason,
		  (SELECT json_agg(json_build_object('name', 'I-' || x.seq, 'level', n.level, 'state', x.state) ORDER BY x.seq)
		   FROM intent_need n JOIN intent x ON x.id = n.need_id WHERE n.intent_id = i.id AND ${UNMET}) AS waits
		 FROM (${REVIEWS_SQL}) q JOIN intent i ON i.id = q.intent_id
		 LEFT JOIN delivery.board c ON c.intent = q.intent_id
		 WHERE ($1::uuid[] IS NULL OR q.intent_id = ANY($1::uuid[])) AND c.phase IS DISTINCT FROM 'live'`,
		[ids]
	);
export const standingOf = async (ctx: OpContext, id: string): Promise<Standing | null> =>
	(await standings(ctx, [id]))[0] ?? null;

/** Why live's own verification sent this commit back, from its snapshot. Null: it did not. */
export async function redOf(ctx: OpContext, r: Standing): Promise<string | null> {
	if (r.revision_head !== r.head) return null;
	if (r.revision_state === 'conflict')
		return 'It conflicts with what was verified meanwhile. Merge the newest verified commit into the branch and say READY for the result.';
	// I-484: a rule kept it out. Merging changes nothing; the code has to.
	if (r.revision_state === 'refused') {
		// Another intent changes the same check first: its branch cannot fix that, the new base can.
		const first = r.revision_reason?.match(/is already changed by (I-\d+)$/)?.[1];
		return first
			? `Live refused it: ${r.revision_reason}. Wait until ${first} is verified, then merge the newest verified commit into the branch and say READY for the result.`
			: `Live refused it: ${r.revision_reason}. Change the branch so that no longer holds and say READY for the result.`;
	}
	if (r.revision_state === 'paused')
		return 'Its verification could not finish three times. Merge the newest verified commit into the branch and say READY for the result.';
	if (r.revision_state !== 'failed') return null;
	const [red] = await ctx.db.query<{
		snapshot: string;
		run: string | null;
		quality: boolean;
		checks: string[] | null;
	}>(
		`SELECT j.id::text AS snapshot, j.run_id AS run, j.state = 'red' AND j.verdicts IS NULL AS quality,
		 (SELECT array_agg(DISTINCT o.location) FROM jsonb_each(j.verdicts) e
		  JOIN delivery.obligation o ON o.key = e.key WHERE e.value = 'false') AS checks
		 FROM delivery.snapshot j WHERE $1::bigint = ANY(j.members) ORDER BY j.id DESC LIMIT 1`,
		[r.revision]
	);
	// I-484: only delivery.quality_red makes a snapshot red without verdicts: its browser tests or CI.
	if (red?.quality)
		return `Its browser tests or CI were red in run ${red.run} (${runUrl(red.run)}); fix them and say READY for the result.`;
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
	const { step, says, on, tap } = nextStep(r, r);
	return {
		step,
		says,
		on,
		...(tap && { tap }),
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
