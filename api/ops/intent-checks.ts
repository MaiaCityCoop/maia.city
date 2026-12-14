// I-463: what checking an intent's current commit showed: each of its own proofs, and the general
// checks as one number with the failed ones named. Only a finished verification of exactly this
// commit counts, alone for a red one: in a shared red batch nobody knows yet whose failure it is.
// I-487: each result says whether the version that ran is the one in question now.
import { GATE_REVISION } from './gate-library';
import { DELIVERY_FROM } from './delivery';
import type { OpContext } from './registry';
import type { IntentChecks } from '../shared';

/** A broken build fails everything at once; the page and a claim's brief need only the first. */
const NAMED = 50;
const CHECKS = `WITH run AS (
 SELECT j.id, j.state, j.finished_at, j.run_id, j.verdicts, j.readings
 ${DELIVERY_FROM} LEFT JOIN pr_facts f ON f.pr_number=i.pr_number
 JOIN delivery.snapshot j ON d.id=ANY(j.members) AND d.id<>ALL(j.conflicts)
 WHERE i.id=$1 AND (f.head_sha IS NULL OR f.head_sha=d.head) AND j.finished_at IS NOT NULL
 AND jsonb_typeof(j.verdicts)='object' AND ((d.state='verified' AND j.state='green')
  OR (d.state='failed' AND j.state='red'))
 ORDER BY j.id DESC LIMIT 1
), keys AS (
 SELECT v.key, v.value='true'::jsonb AS passed FROM run, jsonb_each(run.verdicts) v
 UNION ALL
 SELECT k::text, NULL FROM delivery.stream s JOIN delivery.policy p ON p.digest=s.policy,
 unnest(p.required) k WHERE NOT EXISTS (SELECT 1 FROM run)
), found AS (
 SELECT DISTINCT ON (k.key) k.key, k.passed, o.location, o.spec, g.id AS gate, g.seq, g.title,
 EXISTS (SELECT 1 FROM ref r WHERE r.from_id=$1 AND r.rel='requires' AND r.to_id=g.id) AS own,
 gd.def_hash=coalesce((SELECT c.def_hash FROM gate_change c WHERE c.intent_id=$1
  AND c.gate_id=g.id AND c.applied_at IS NULL),g.def_hash) AS current
 FROM keys k LEFT JOIN delivery.obligation o ON o.key=k.key
 LEFT JOIN (gate_def gd JOIN gate g ON g.id=gd.gate_id) ON ${GATE_REVISION}
 ORDER BY k.key, own DESC, current DESC NULLS LAST, (g.state='active') DESC, g.seq
), shown AS (
 SELECT own, passed, json_build_object('gate',gate,'name','G-' || seq,
  'title',coalesce(title,location,'A check of this change'),'passed',passed,
  'value',(SELECT item->'value' FROM run, jsonb_array_elements(run.readings) item
   WHERE item->>'key'=key LIMIT 1),
  'rule',spec->>'rule','runner',spec->>'runner','baseline',spec->'baseline',
  'current',coalesce(current,false)) AS result,
 coalesce(seq,0) AS place, location
 FROM found WHERE own OR NOT passed
)
SELECT (SELECT count(*)::int FROM found WHERE NOT own) AS total,
 coalesce((SELECT CASE state WHEN 'green' THEN 'passed' ELSE 'failed' END FROM run),'waiting') AS state,
 (SELECT finished_at FROM run) AS at, (SELECT id::text FROM run) AS snapshot,
 (SELECT run_id FROM run) AS run,
 coalesce((SELECT json_agg(result ORDER BY place) FROM shown WHERE own AND passed IS NOT NULL),'[]') AS own,
 (SELECT count(*)::int FROM shown WHERE NOT own) AS failures,
 coalesce((SELECT json_agg(result ORDER BY place,location) FROM (SELECT result, place, location FROM shown WHERE NOT own
  ORDER BY place,location LIMIT ${NAMED}) first),'[]') AS failed`;

export async function checksOf(ctx: OpContext, intent: string) {
	const [row] = await ctx.db.query<IntentChecks>(CHECKS, [intent]);
	return row;
}

/**
 * The one rule for what proves a todo (t): a gate it is linked to that its intent requires (r is the
 * intent's link to the todo). Any other gate is not measured for this intent.
 */
const PROVES = `FROM ref p JOIN ref q ON q.to_id=p.to_id AND q.rel='requires' AND q.from_id=r.from_id
 WHERE p.from_id=t.id AND p.rel='about'`;
export const PROOFS = `ARRAY(SELECT p.to_id ${PROVES} ORDER BY p.position) AS proofs`;

/** The todos of these intents that nothing proves; a dropped one needs no proof. */
export async function unproved(ctx: OpContext, intents: string[]) {
	const rows = await ctx.db.query<{ title: string }>(
		`SELECT t.title FROM ref r JOIN todo t ON t.id=r.to_id
 WHERE r.from_id=ANY($1::uuid[]) AND r.rel='todo' AND t.dropped IS NULL
 AND NOT EXISTS (SELECT 1 ${PROVES}) ORDER BY r.position`,
		[intents]
	);
	return rows.map((r) => r.title);
}
