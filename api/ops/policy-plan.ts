// Recompute on the same transaction as staging or signing. Preview prefixes
// and previously cached gate metadata cannot authorize a policy.
import { z } from 'zod';
import { bind, defHash, parseRule, plan, type Check, type Plan } from '../gates';
import { changesOf, overlay } from './gate-changes';
import { plannedGates, RUNNABLE } from './gates';
import { OpError, type OpContext } from './registry';

const spec = z.strictObject({
	path: z
		.string()
		.regex(/^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$/)
		.refine((p) => !p.split('/').some((s) => !s || s === '.' || s === '..')),
	name: z.string().min(1).max(200).optional()
});
type Gate = { gate_id: string; def_hash: string };
type Definition = Gate & {
	runner: Check['runner'];
	spec: Record<string, unknown>;
	rule: string;
	source_hash: string;
	tolerance: number;
	baseline: number | null;
};

export async function policyPlan(ctx: OpContext, intent: string): Promise<Plan> {
	const changes = await changesOf(ctx, intent);
	const active = (await plannedGates(ctx, intent)) as Gate[];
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
	const rows = await ctx.db.query<Definition>(
		`SELECT d.gate_id,d.def_hash,d.runner,d.spec,d.rule,d.source_hash,d.tolerance,
 (SELECT b.value FROM baseline b WHERE b.gate_id=d.gate_id ORDER BY b.at DESC,b.id LIMIT 1) AS baseline
 FROM unnest($1::uuid[],$2::text[]) AS u(gate_id,def_hash)
 JOIN gate_def d USING(gate_id,def_hash) ORDER BY d.gate_id`,
		[[...selected.keys()], [...selected.values()]]
	);
	if (rows.length !== selected.size) throw new OpError(400, 'incomplete_policy');
	const mounts = new Map<string, string>();
	const checks = rows.map((row) => {
		const { path, name } = spec.parse(row.spec);
		const { rule, runner, tolerance, baseline, source_hash: source } = row;
		parseRule(rule);
		if (
			!RUNNABLE.includes(runner) ||
			!/^[a-f0-9]{64}$/.test(source) ||
			defHash(row) !== row.def_hash ||
			(mounts.has(path) && mounts.get(path) !== source)
		)
			throw new OpError(400, 'invalid_policy_definition');
		mounts.set(path, source);
		return bind(
			{ source, runner, rule, tolerance, baseline, ...(name ? { filter: name } : {}) },
			path
		);
	});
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
	return result;
}
