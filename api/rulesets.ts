// I-213, I-255: the branch rules, as data. .github/rulesets/*.json holds every GitHub ruleset as the
// API takes it; the required checks' files are generated from api/checks.ts (checksRuleset), and
// protected.json is the one written by hand. Live carries them in its bundle (wanted) and its
// healing pass holds GitHub's rulesets to them (drift); scripts/rulesets.ts writes the generated
// files and checks the same from a shell.
import { canonical } from './gates/def-hash';
import protectedRuleset from '../.github/rulesets/protected.json';
import { BRANCHES, requiredOn, type Branch } from './checks';

export type Check = { context: string; integration_id?: number };
export type Rule = { type: string; parameters?: Record<string, unknown> };
export type Ruleset = {
	name: string;
	target: string;
	enforcement: string;
	conditions: { ref_name: { include: string[]; exclude: string[] } };
	rules: Rule[];
	bypass_actors: { actor_id: number; actor_type: string; bypass_mode: string }[];
};

export const DIR = '.github/rulesets';

/** The ruleset a branch's required checks are, generated from api/checks.ts. */
export function checksRuleset(branch: Branch): Ruleset {
	return {
		name: `checks: ${branch}`,
		target: 'branch',
		enforcement: 'active',
		conditions: { ref_name: { include: [`refs/heads/${branch}`], exclude: [] } },
		rules: [
			{
				type: 'required_status_checks',
				parameters: {
					do_not_enforce_on_create: false,
					strict_required_status_checks_policy: false,
					required_status_checks: requiredOn(branch).map((c) => ({
						context: c.name,
						integration_id: c.app
					}))
				}
			}
		],
		// Only an admin, and only through a PR, may merge into main without them; next and live
		// move by promotion alone.
		bypass_actors:
			branch === 'main'
				? [{ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'pull_request' }]
				: []
	};
}

/** The generated files: name and text, exactly as `write` leaves them (tabs, trailing newline). */
export const generated = () =>
	BRANCHES.map((b) => ({
		file: `checks-${b}.json`,
		text: `${JSON.stringify(checksRuleset(b), null, '\t')}\n`
	}));

/** The checks a ruleset requires. */
export const checksOf = (r: Pick<Ruleset, 'rules'>): Check[] =>
	r.rules
		.filter((x) => x.type === 'required_status_checks')
		.flatMap((x) => (x.parameters?.required_status_checks as Check[] | undefined) ?? []);

// The API can reorder checks and merge methods. Compare complete parameters,
// including nested review restrictions and any new fields GitHub returns.
function ruleShape({ type, parameters }: Rule) {
	if (!parameters) return type;
	const fields = { ...parameters };
	if (type === 'required_status_checks' && Array.isArray(fields.required_status_checks)) {
		fields.required_status_checks = fields.required_status_checks
			.map(
				(check: Check) => `${check.context}@${check.integration_id ?? 'any'} ${canonical(check)}`
			)
			.sort();
	}
	if (type === 'pull_request' && Array.isArray(fields.allowed_merge_methods))
		fields.allowed_merge_methods = [...fields.allowed_merge_methods].sort();
	return `${type} ${canonical(fields)}`;
}

/** A ruleset reduced to what decides who may merge what, in a stable order. */
function shape(r: Ruleset) {
	const sorted = (xs: string[]) => [...xs].sort();
	return {
		target: r.target,
		enforcement: r.enforcement,
		include: sorted(r.conditions.ref_name.include),
		exclude: sorted(r.conditions.ref_name.exclude),
		rules: sorted(r.rules.map(ruleShape)),
		bypass: sorted(r.bypass_actors.map((b) => `${b.actor_type}:${b.actor_id}:${b.bypass_mode}`))
	};
}

/** How GitHub's rulesets differ from the files, one line per difference; empty when equal. */
export function drift(want: Ruleset[], have: Ruleset[]): string[] {
	const out: string[] = [];
	for (const w of want) {
		const matches = have.filter((x) => x.name === w.name);
		if (matches.length > 1) out.push(`${w.name}: duplicate rulesets on GitHub`);
		const h = matches[0];
		if (!h) {
			out.push(`${w.name}: missing on GitHub`);
			continue;
		}
		const [a, b] = [shape(w), shape(h)];
		for (const k of Object.keys(a) as (keyof typeof a)[])
			if (JSON.stringify(a[k]) !== JSON.stringify(b[k]))
				out.push(
					`${w.name}: ${k} is ${JSON.stringify(b[k])}, the file says ${JSON.stringify(a[k])}`
				);
	}
	for (const h of have.filter((x) => !want.some((w) => w.name === x.name)))
		out.push(`${h.name}: on GitHub but in no file under ${DIR}`);
	return out;
}

/** The rulesets the repository says GitHub must hold: protected.json and the generated ones. */
export const wanted = (): Ruleset[] => [
	protectedRuleset as Ruleset,
	...BRANCHES.map(checksRuleset)
];
