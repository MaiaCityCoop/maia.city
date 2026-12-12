import type { OpContext } from './registry';
import { direction, parseRule } from '../gates';
type LibraryRow = { rule: string; state: string };

/** I-233: an active gate whose rule has a direction, so its baseline tightens it: a ratchet. */
export const isRatchet = (g: LibraryRow) =>
	g.state === 'active' && direction(parseRule(g.rule).op) !== 'exact';

/** The gate library's rows, global gates first; limit null reads them all. */
export function libraryRows(ctx: OpContext, limit: number | null, offset: number) {
	return ctx.db.query<LibraryRow>(
		`SELECT g.id, 'G-' || g.seq AS name, g.title, g.description, g.runner, g.rule, g.strength,
		        g.scope, g.state, g.baseline, g.def_hash, g.updated_at, g.skill_id,
		        (SELECT s.name FROM skill s WHERE s.id = g.skill_id) AS skill,
		        (SELECT s.line FROM skill s WHERE s.id = g.skill_id) AS skill_line,
		        (SELECT json_build_object('pass', v.pass, 'value', v.value, 'limit', v.limit_value,
		                  'commit_sha', v.commit_sha, 'pr_number', v.pr_number, 'at', v.at)
		           FROM verdict v WHERE v.gate_id = g.id ORDER BY v.at DESC, v.xmin::text::bigint DESC LIMIT 1) AS latest,
		        (SELECT v.value FROM verdict v WHERE v.gate_id = g.id AND v.ref = 'refs/heads/main'
		          ORDER BY v.at DESC, v.xmin::text::bigint DESC LIMIT 1) AS main,
		        (SELECT coalesce(json_agg(t.value ORDER BY t.at, t.tx), '[]'::json) FROM (
		           SELECT v.value, v.at, v.xmin::text::bigint AS tx FROM verdict v
		            WHERE v.gate_id = g.id AND v.pr_number IS NULL
		            ORDER BY v.at DESC, tx DESC LIMIT 20) t) AS trend,
		        (SELECT count(*)::int FROM ref r WHERE r.to_id = g.id AND r.rel = 'requires') AS required_by
		 FROM gate g
		 ORDER BY (g.scope = 'global') DESC, g.seq LIMIT $1 OFFSET $2`,
		[limit, offset]
	);
}
