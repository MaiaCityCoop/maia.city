import { BASELINE_FOR, GATE_BASELINE } from './gate-columns';
import type { OpContext } from './registry';
import { direction, parseRule, judgeValue, type Check } from '../gates';
type LibraryRow = { rule: string; state: string };

/** I-233: an active gate whose rule has a direction, so its baseline tightens it: a ratchet. */
export const isRatchet = (g: LibraryRow) =>
	g.state === 'active' && direction(parseRule(g.rule).op) !== 'exact';

// Which version of which gate an obligation (o) of a verification checked. Its baseline may have
// moved since, so it names the gate and proves nothing about today's rule.
export const GATE_REVISION = `gd.spec->>'path'=o.location AND gd.source_hash=o.spec->>'source'
 AND gd.runner=o.spec->>'runner' AND gd.rule=o.spec->>'rule'
 AND gd.spec->>'name' IS NOT DISTINCT FROM o.spec->>'filter'`;

// The intent and the library must resolve the same active definition against the signed policy.
export const GATE_OBLIGATION = `FROM gate_def gd JOIN delivery.obligation o ON o.location=gd.spec->>'path'
 AND o.spec=jsonb_build_object('source',gd.source_hash,'runner',gd.runner,
   'rule',gd.rule,'tolerance',gd.tolerance,'baseline',
   ${BASELINE_FOR('definition')})
   || CASE WHEN gd.spec ? 'name' THEN jsonb_build_object('filter',gd.spec->>'name') ELSE '{}'::jsonb END`;

// The card and library share one proof of a unique, completed reading.
export const VERIFIED_READING = `CROSS JOIN LATERAL (
 SELECT (jsonb_agg(item)->0) AS reading FROM jsonb_array_elements(j.readings) item
 WHERE item->>'key'=o.key HAVING count(*)=1
) measured`;
export const PASSED_READING = `j.state='green' AND j.finished_at IS NOT NULL
 AND j.verdicts->(o.key::text)='true'::jsonb AND jsonb_typeof(reading->'value')='number'
 AND (o.spec->>'runner'='metric' OR reading->'value'='1'::jsonb)`;

// Only the Live stream's verified tip can speak for this policy. Never fill gaps
// in a new policy with a verdict from the previous runner or a historical PR.
export const CURRENT_GATE = `(SELECT CASE WHEN count(*)=1 THEN (json_agg(json_build_object(
   'snapshot',j.id::text,'commit_sha',j.candidate,'at',j.finished_at,
   'value',reading->'value','spec',o.spec)) -> 0) END
 ${GATE_OBLIGATION}
 JOIN delivery.policy p ON o.key=ANY(p.required)
 JOIN delivery.stream s ON s.policy=p.digest
 JOIN delivery.snapshot j ON j.candidate=s.verified AND j.policy=p.digest AND j.runner_sha=s.runner
 ${VERIFIED_READING}
 WHERE g.state='active' AND gd.gate_id=g.id AND gd.def_hash=g.def_hash
 AND ${PASSED_READING}) AS latest`;

export type GateResult = { latest: { snapshot: string; value: number; spec: Check } | null };
export function currentResult<T extends GateResult>(row: T) {
	if (!row.latest) return row;
	const { spec, ...reading } = row.latest;
	const result = judgeValue(spec.rule, reading.value, spec.baseline, spec.tolerance);
	return { ...row, latest: result.pass ? { ...reading, ...result } : null };
}

/** The gate library's rows, global gates first; limit null reads them all. */
export async function libraryRows(ctx: OpContext, limit: number | null, offset: number) {
	const rows = await ctx.db.query<LibraryRow & GateResult>(
		`SELECT g.id, 'G-' || g.seq AS name, g.title, g.description, g.runner, g.rule, g.strength,
		        g.scope, g.state, ${GATE_BASELINE}, g.def_hash, g.updated_at, g.skill_id,
		        (SELECT s.name FROM skill s WHERE s.id = g.skill_id) AS skill,
		        (SELECT s.line FROM skill s WHERE s.id = g.skill_id) AS skill_line,
		        ${CURRENT_GATE},
		        (SELECT v.value FROM verdict v WHERE v.gate_id = g.id AND v.ref = 'refs/heads/main'
		          ORDER BY v.at DESC, v.xmin::text::bigint DESC LIMIT 1) AS main,
		        (SELECT coalesce(json_agg(t.value ORDER BY t.at, t.tx), '[]'::json) FROM (
		           SELECT v.value, v.at, v.xmin::text::bigint AS tx FROM verdict v
		            WHERE v.gate_id = g.id AND v.ref = 'refs/heads/main'
		            ORDER BY v.at DESC, tx DESC LIMIT 20) t) AS trend,
		        (SELECT count(*)::int FROM ref r WHERE r.to_id = g.id AND r.rel = 'requires') AS required_by
		 FROM gate g
		 ORDER BY (g.scope = 'global') DESC, g.seq LIMIT $1 OFFSET $2`,
		[limit, offset]
	);
	return rows.map(currentResult);
}
