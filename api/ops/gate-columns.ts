/** I-181: every column of a gate and of a gate_def row, named (no SELECT *). */
const GATE_FIELDS =
	'id, seq, title, description, runner, spec, rule, strength, scope, def_hash, owner, created_at, updated_at, state, activated_by, activated_at, skill_id'.split(
		', '
	);
const DEF_FIELDS =
	'def_hash, gate_id, runner, spec, rule, tolerance, source_hash, created_by, created_at, title, description'.split(
		', '
	);
// The baseline history is authoritative even when the retired judge's cached column differs.
const GATE_ID = { gate: 'g.id', definition: 'gd.gate_id', selected: 'u.gate_id' } as const;
export const BASELINE_FOR = (row: keyof typeof GATE_ID) =>
	`(SELECT b.value FROM baseline b WHERE b.gate_id=${GATE_ID[row]} ORDER BY b.at DESC,b.id LIMIT 1)`;
export const GATE_BASELINE = `${BASELINE_FOR('gate')} AS baseline`;
export const G_GATE_ROW = [...GATE_FIELDS.map((c) => `g.${c}`), GATE_BASELINE].join(', ');
export const DEF_ROW = DEF_FIELDS.join(', ');
export const D_DEF_ROW = DEF_FIELDS.map((c) => `d.${c}`).join(', ');
