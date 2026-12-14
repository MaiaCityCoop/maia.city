// I-272: what a person reviews before signing, read from live's own records: per intent its First
// principles, the areas its reviewed head touched and whether the change is quiet. The one place these
// rules live; the release ops only call them.
import type { Forge } from '../forge';
import { isLooser } from '../gates';
import { log } from '../log';
import type { OpContext } from './registry';

/** The areas a signer must look at, each with the paths that mean it. */
const AREAS: [string, RegExp][] = [
	['access', /^api\/(access\/|auth\.ts$|identity\.ts$)/],
	['secrets and services', /^(api\/(config\.ts$|services\/|adapters\/)|\.env)/],
	['billing', /^api\/(billing\/|ops\/billing)/],
	['database migrations', /^db\/migrations\//],
	['workflows and deploy', /^(\.github\/workflows\/|neon\.ts$)/],
	['maia mod and worker', /^(mods\/|cloud\/worker\.md$)/]
];

/** The risky areas these paths touch, in the order above. */
export function riskAreas(paths: string[]): string[] {
	return AREAS.filter(([, re]) => paths.some((p) => re.test(p))).map(([name]) => name);
}

const QUIET = /^(gates\/|test\/|e2e\/)|\.test\.ts$/;

/** A change to tests and gates only: little to review. No paths is not quiet, it is unknown. */
export function isQuiet(paths: string[]): boolean {
	return paths.length > 0 && paths.every((p) => QUIET.test(p));
}

/** The text of the goal's "## First principles" section, or null. */
export function principlesOf(goal: string): string | null {
	const m = /^## First principles[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(goal);
	const text = m?.[1]?.trim();
	return text ? text : null;
}

/** What a change replaces: recorded once it applied, the version in force until then. */
export const BEFORE = {
	def_hash:
		"CASE WHEN c.applied_at IS NULL THEN CASE WHEN g.state='active' THEN g.def_hash END ELSE c.prev_def_hash END",
	state: 'CASE WHEN c.applied_at IS NULL THEN g.state ELSE c.prev_state END'
};

/** I-272: what each intent carries beyond the signed record, for the person reviewing it. */
const REVIEW_COLUMNS = `i.id, i.goal, i.created_at,
	(SELECT coalesce(json_agg(json_build_object('name', 'G-' || g.seq, 'rule', d.rule,
	        'tolerance', d.tolerance, 'prev_rule', p.rule, 'prev_tolerance', p.tolerance,
	        'security_changed', ${BEFORE.state} = 'active' AND c.def_hash IS DISTINCT FROM ${BEFORE.def_hash}
	          AND EXISTS (SELECT 1 FROM skill s WHERE s.id = g.skill_id AND s.name = 'Security'))
	        ORDER BY g.seq), '[]')
	   FROM gate_change c JOIN gate g ON g.id = c.gate_id
	   LEFT JOIN gate_def d ON d.gate_id = c.gate_id AND d.def_hash = c.def_hash
	   LEFT JOIN gate_def p ON p.gate_id = c.gate_id AND p.def_hash = ${BEFORE.def_hash}
	  WHERE c.intent_id = i.id) AS rules,
	(SELECT count(*)::int FROM ref r JOIN trace t ON t.id = r.from_id
	  WHERE r.to_id = i.id AND r.rel = 'about' AND t.title LIKE 'Fix round%') AS fix_rounds,
	(SELECT count(*)::int FROM ref r JOIN trace t ON t.id = r.from_id
	  WHERE r.to_id = i.id AND r.rel = 'about' AND t.title LIKE 'Reverted%') AS reverts,
	(SELECT max(t.at) FROM ref r JOIN trace t ON t.id = r.from_id
	  WHERE r.to_id = i.id AND r.rel = 'about' AND t.kind = 'state' AND t.title LIKE '%-> proposal')
	  AS proposed_at`;

type Rules = {
	name: string;
	rule: string | null;
	tolerance: number | null;
	prev_rule: string | null;
	prev_tolerance: number | null;
	/** I-451: an active Security gate got a new definition. Its rule can read the same while its source holds less. */
	security_changed: boolean | null;
};
type ReviewRow = {
	id: string;
	goal: string;
	created_at: string;
	rules: Rules[];
	fix_rounds: number;
	reverts: number;
	proposed_at: string | null;
};
export type Shown = { id: string; base: string; head: string; gates: { name: string }[] };

/** A retirement, a looser rule or more slack loosens what the gate held. */
function loosens(r: Rules) {
	if (!r.prev_rule) return false;
	if (!r.rule) return true;
	return isLooser(r.rule, r.prev_rule) || Number(r.tolerance) > Number(r.prev_tolerance);
}

// Review only immutable comparisons. A branch or PR can move after admission.
// Keep the cache bounded and retry transient failures on the next review.
const cache = new WeakMap<Forge, Map<string, string[]>>();
async function pathsFor(ctx: OpContext, { base, head }: Shown, budget: { left: number }) {
	const forge = ctx.ports.forge;
	if (!forge) return null;
	const comparisons = cache.get(forge) ?? new Map<string, string[]>();
	cache.set(forge, comparisons);
	const key = `${base}:${head}`;
	const cached = comparisons.get(key);
	if (cached) return cached;
	if (budget.left-- <= 0) return null;
	try {
		const files = await forge.compare(base, head);
		// GitHub caps compare responses. Never mark a truncated diff quiet.
		if (!files.length || files.length >= 300) return null;
		const paths = files.map((f) => f.path);
		if (comparisons.size >= 128) comparisons.delete(comparisons.keys().next().value!);
		comparisons.set(key, paths);
		return paths;
	} catch (e) {
		log('warn', 'release.areas_unread', { base, head, error: e });
		return null;
	}
}

/** The paths one change touched, or null when they cannot be read. */
export const changedPaths = (ctx: OpContext, i: Shown) => pathsFor(ctx, i, { left: 1 });

/** I-272: each intent with its principles, gate rules, touched areas and numbers. */
export async function reviewed(ctx: OpContext, intents: Shown[]) {
	const rows = await ctx.db.query<ReviewRow>(
		`SELECT ${REVIEW_COLUMNS} FROM intent i WHERE i.id = ANY($1::uuid[])`,
		[intents.map((i) => i.id)]
	);
	const by = new Map(rows.map((r) => [r.id, r]));
	const budget = { left: 10 };
	return Promise.all(
		intents.map(async (i) => {
			const r = by.get(i.id);
			if (!r) return i;
			const rules = new Map(r.rules.map((x) => [x.name, x]));
			const paths = await pathsFor(ctx, i, budget);
			const proposed = r.proposed_at ? new Date(r.proposed_at).getTime() : Date.now();
			return {
				...i,
				principles: principlesOf(r.goal),
				gates: i.gates.map((g) => {
					const x = rules.get(g.name);
					return {
						...g,
						rule: x?.rule ?? null,
						prev_rule: x?.prev_rule ?? null,
						loosens: !!x && loosens(x),
						security_changed: !!x?.security_changed
					};
				}),
				areas: paths ? riskAreas(paths) : null,
				quiet: paths ? isQuiet(paths) : false,
				numbers: {
					fix_rounds: r.fix_rounds,
					reverts: r.reverts,
					idea_to_proposal_s: Math.max(
						0,
						Math.round((proposed - new Date(r.created_at).getTime()) / 1000)
					)
				}
			};
		})
	);
}
