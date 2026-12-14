import { BASELINE_FOR } from './gate-columns';
// I-467: the one place a set of checks is derived: what is in force, plus the net change of the
// intents that wait for a release. Composition, admission, staging, the signer's card and the
// observation all ask here. Nothing cached and no proposal text can stand in for it.
import { z } from 'zod';
import { bind, validMountPath, defHash, parseRule, plan, type Check, type Plan } from '../gates';
import { changesOf, overlay } from './gate-changes';
import { plannedGates, RUNNABLE } from './gates';
import { OpError, type DbContext } from './registry';

const spec = z.strictObject({
	path: z.string().refine(validMountPath),
	name: z.string().min(1).max(200).optional()
});
type Ref = { gate_id: string; def_hash: string };
type Definition = Ref & {
	name: string;
	title: string;
	skill: string | null;
	runner: Check['runner'];
	spec: Record<string, unknown>;
	rule: string;
	source_hash: string;
	tolerance: number;
	baseline: number | null;
};

/** The exact versions, each bound to its place, rule, baseline and source. */
async function versionsOf(ctx: DbContext, refs: Ref[]) {
	const rows = await ctx.db.query<Definition>(
		`SELECT d.gate_id,d.def_hash,'G-'||g.seq AS name,coalesce(d.title,g.title) AS title,s.name AS skill,
 d.runner,d.spec,d.rule,d.source_hash,d.tolerance,${BASELINE_FOR('selected')} AS baseline
 FROM unnest($1::uuid[],$2::text[]) AS u(gate_id,def_hash)
 JOIN gate_def d USING(gate_id,def_hash) JOIN gate g ON g.id=d.gate_id
 LEFT JOIN skill s ON s.id=g.skill_id ORDER BY g.seq`,
		[refs.map((r) => r.gate_id), refs.map((r) => r.def_hash)]
	);
	if (rows.length !== refs.length) throw new OpError(400, 'incomplete_policy');
	return rows.map((row) => {
		const { path, name } = spec.parse(row.spec);
		const { rule, runner, tolerance, baseline, source_hash: source } = row;
		parseRule(rule);
		if (
			!RUNNABLE.includes(runner) ||
			!/^[a-f0-9]{64}$/.test(source) ||
			defHash(row) !== row.def_hash
		)
			throw new OpError(400, 'invalid_policy_definition');
		const check = bind(
			{ source, runner, rule, tolerance, baseline, ...(name ? { filter: name } : {}) },
			path
		);
		const { gate_id, def_hash, title, skill } = row;
		return { gate_id, def_hash, name: row.name, title, skill, check };
	});
}
type CheckSet = Plan & { versions: Awaited<ReturnType<typeof versionsOf>> };

/** What these intents leave of each gate, in their order: the last word counts. */
async function netChanges(ctx: DbContext, intents: string[]) {
	const net = new Map<string, Ref['def_hash'] | null>();
	for (const c of await changesOf(ctx, intents)) net.set(c.gate_id, c.def_hash);
	return [...net].map(([gate_id, def_hash]) => ({ gate_id, def_hash }));
}

export async function policyPlan(ctx: DbContext, intent: string | string[]): Promise<CheckSet> {
	const intents = [intent].flat();
	const changes = await netChanges(ctx, intents);
	const active = (await plannedGates(ctx, intents)) as Ref[];
	const gates = await overlay(ctx, active, changes, RUNNABLE);
	const selected = new Map(gates.map((g) => [g.gate_id, g.def_hash]));
	// An inner join in the preview would silently omit a broken active definition.
	const [broken] = await ctx.db.query(
		`SELECT g.id FROM gate g
 LEFT JOIN gate_def d ON d.gate_id=g.id AND d.def_hash=g.def_hash
 WHERE g.state='active' AND g.runner=ANY($1::text[])
 AND (d.gate_id IS NULL OR d.runner<>g.runner) LIMIT 1`,
		[RUNNABLE]
	);
	if (
		broken ||
		!gates.length ||
		gates.length !== selected.size ||
		changes.some((c) => c.def_hash !== null && selected.get(c.gate_id) !== c.def_hash)
	)
		throw new OpError(400, 'incomplete_policy');
	const versions = await versionsOf(ctx, gates);
	const mounts = new Map<string, string>();
	for (const { check } of versions) {
		const { source } = check.check;
		if ((mounts.get(check.path) ?? source) !== source)
			throw new OpError(400, 'invalid_policy_definition');
		mounts.set(check.path, source);
	}
	const checks = versions.map((v) => v.check);
	const result = plan(checks, checks);
	// A previously signed check may leave the registry only through an explicit
	// replacement or retirement, even if its original intent is no longer planned.
	const [drop] = await ctx.db.query(
		`SELECT k FROM delivery.stream s JOIN delivery.policy p ON p.digest=s.policy
 CROSS JOIN LATERAL unnest(p.required) AS prior(k)
 LEFT JOIN delivery.obligation o ON o.key=k
 WHERE NOT(k=ANY($1::text[])) AND NOT EXISTS (
   SELECT 1 FROM gate g JOIN gate_def d ON d.gate_id=g.id AND d.def_hash=g.def_hash
   WHERE g.id=ANY($2::uuid[]) AND g.state='active' AND d.runner=o.spec->>'runner'
   AND d.rule=o.spec->>'rule' AND d.tolerance=(o.spec->>'tolerance')::float8
   AND d.source_hash=o.spec->>'source' AND d.spec->>'path'=o.location
   AND d.spec->>'name' IS NOT DISTINCT FROM o.spec->>'filter'
 ) LIMIT 1`,
		[result.required, changes.map((c) => c.gate_id)]
	);
	if (drop) throw new OpError(400, 'policy_drop_requires_change');
	return { ...result, versions };
}

/** Intents verified for a release nobody observed yet, oldest first; up to one snapshot or all. */
export async function unobserved(ctx: DbContext, through?: string) {
	const rows = await ctx.db.query<{ intent: string }>(
		`SELECT m->>'intent' AS intent FROM jsonb_array_elements(
 delivery.members_through(coalesce($1::bigint,9223372036854775807))) WITH ORDINALITY AS t(m,n) ORDER BY n`,
		[through ?? null]
	);
	return rows.map((r) => r.intent);
}
