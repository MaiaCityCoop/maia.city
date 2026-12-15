import { BASELINE_FOR } from './gate-columns';
// I-467: the one place a set of checks is derived: what is in force, plus the net change of the
// intents that wait for a release. Composition, admission, staging, the signer's card and the
// observation all ask here. Nothing cached and no proposal text can stand in for it.
import { z } from 'zod';
import {
	bind,
	validMountPath,
	defHash,
	isLooserCheck,
	parseRule,
	plan,
	restore,
	verdicts,
	type Check,
	type Plan,
	type Reading
} from '../gates';
import { changesOf, overlay } from './gate-changes';
import { plannedGates, RUNNABLE } from './gates';
import { HISTORICAL } from './open-work';
import { OpError, one, type DbContext } from './registry';
import { ASSIGNED, ASSIGNMENT } from './snapshot-assignment';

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
async function versionsOf(ctx: DbContext, refs: Ref[], runners = RUNNABLE) {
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
		const place = spec.safeParse(row.spec);
		if (!place.success) throw new OpError(400, 'invalid_policy_definition');
		const { path, name } = place.data;
		const { rule, runner, tolerance, baseline, source_hash: source } = row;
		parseRule(rule);
		if (
			!runners.includes(runner) ||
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
type Version = Awaited<ReturnType<typeof versionsOf>>[number];
export type CheckSet = Plan & { versions: Version[] };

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
	if (new Set(checks.map((c) => c.key)).size !== checks.length)
		throw new OpError(400, 'duplicate_check');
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

export async function registeredPolicy(ctx: DbContext, policy: string) {
	const [registry] = await ctx.db.query<Parameters<typeof restore>[0]>(
		`select p.digest as policy,p.required::text[] as required,'{}'::text[] as extra,
 jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'path',o.location,'check',o.spec)) as definitions
 from delivery.policy p join delivery.obligation o on o.key=any(p.required)
 where p.digest=$1 group by p.digest,p.required`,
		[policy]
	);
	if (!registry) throw new OpError(400, 'missing_policy');
	return restore(registry);
}

const side = ({ def_hash, title, check }: Version) => {
	const { runner, filter, rule, tolerance, baseline, source } = check.check;
	const { path } = check;
	// I-484: a historical check is no obligation, so it has no key.
	const key = RUNNABLE.includes(runner) ? check.key : null;
	return { def_hash, title, key, path, runner, filter, rule, tolerance, baseline, source };
};
type Side = ReturnType<typeof side>;

/** More passes than before: a removed check, a looser rule, more slack or a looser held value. */
function loosens(before: Side | null, after: Side | null) {
	if (!before) return false;
	return !after || after.filter !== before.filter || isLooserCheck(after, before);
}

/**
 * Every check that differs between the set in force and `next`, named from the two sets themselves.
 * A difference no gate accounts for, or a gate change that moves no check, is refused: nothing may
 * start, stop or change unseen.
 */
export async function checkChanges(ctx: DbContext, next: CheckSet, intents: string[]) {
	const [stream] = await ctx.db.query<{ required: string[] }>(
		'SELECT p.required::text[] AS required FROM delivery.stream s JOIN delivery.policy p ON p.digest=s.policy'
	);
	const force = new Set(stream?.required);
	const planned = new Set(next.required);
	const gone = new Set([...force].filter((k) => !planned.has(k)));
	const net = new Map((await netChanges(ctx, intents)).map((c) => [c.gate_id, c.def_hash]));
	const active = await ctx.db.query<Ref>(
		"SELECT id AS gate_id,def_hash FROM gate WHERE id=ANY($1::uuid[]) AND state='active' AND def_hash IS NOT NULL",
		[[...net.keys()]]
	);
	const before = new Map<string, Version>();
	for (const v of await versionsOf(ctx, active, [...RUNNABLE, ...HISTORICAL])) {
		// I-484: a historical gate is in force nowhere; it may only leave, and that is named too.
		const past = !side(v).key;
		if (past && net.get(v.gate_id) !== null) throw new OpError(400, 'unexplained_check_change');
		if (past || gone.delete(v.check.key)) before.set(v.gate_id, v);
	}
	const after = new Map(
		next.versions.filter((v) => !force.has(v.check.key)).map((v) => [v.gate_id, v])
	);
	const same = new Set(
		active.filter((a) => net.get(a.gate_id) === a.def_hash).map((a) => a.gate_id)
	);
	if (gone.size || [...net.keys()].some((id) => !before.has(id) && !after.has(id) && !same.has(id)))
		throw new OpError(400, 'unexplained_check_change');
	const by = await ctx.db.query<{ gate: string; intents: string[]; brings: string[] }>(
		`SELECT r.to_id AS gate,json_agg(DISTINCT 'I-'||i.seq) AS intents,json_agg(DISTINCT i.id) AS brings FROM (
 SELECT gate_id AS to_id,intent_id AS from_id FROM gate_change WHERE applied_at IS NULL
 UNION SELECT to_id,from_id FROM ref WHERE rel='requires') r JOIN intent i ON i.id=r.from_id
 WHERE i.id=ANY($1::uuid[]) AND r.to_id=ANY($2::uuid[]) GROUP BY r.to_id`,
		[intents, [...new Set([...before.keys(), ...after.keys()])]]
	);
	const causes = new Map(by.map((r) => [r.gate, r]));
	const named = [...new Set([...before.keys(), ...after.keys()])].map((id) => {
		const [old, now] = [before.get(id), after.get(id)];
		const { name, skill } = (old ?? now)!;
		const [b, a] = [old ? side(old) : null, now ? side(now) : null];
		return {
			id,
			name,
			skill,
			before: b,
			after: a,
			loosens: loosens(b, a),
			looser: !!b && !!a && isLooserCheck(a, b),
			intents: (causes.get(id)?.intents ?? []).sort(),
			brings: (causes.get(id)?.brings ?? []).sort()
		};
	});
	const rank = (c: (typeof named)[number]) => Number(c.skill !== 'Security');
	return named.sort(
		(a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en', { numeric: true })
	);
}
export type CheckChange = Awaited<ReturnType<typeof checkChanges>>[number] & {
	/** What the version in force says about the new code: a hint, for Security checks only. */
	old?: { value: number | null; limit: number | null; pass: boolean };
};

/**
 * The versions of changed Security checks that will be replaced, to run once more on the new tree.
 * A version an earlier, unobserved change brought counts too: it may be in force by the signature.
 */
export async function oldVersions(
	ctx: DbContext,
	next: CheckSet,
	extra: string[],
	intents: string[]
) {
	const refs = await ctx.db.query<Ref>(
		`WITH c AS (SELECT gate_id,def_hash FROM gate_change WHERE applied_at IS NULL AND intent_id=ANY($1::uuid[]))
 SELECT c.gate_id,c.def_hash FROM c JOIN gate g ON g.id=c.gate_id JOIN skill s ON s.id=g.skill_id
 WHERE s.name='Security' AND c.def_hash IS NOT NULL
 UNION SELECT g.id,g.def_hash FROM c JOIN gate g ON g.id=c.gate_id JOIN skill s ON s.id=g.skill_id
 WHERE s.name='Security' AND g.state='active' AND g.def_hash IS NOT NULL AND g.runner=ANY($2::text[])`,
		[intents, RUNNABLE]
	);
	const decides = new Set([...next.required, ...extra]);
	return (await versionsOf(ctx, refs)).map((v) => v.check).filter((c) => !decides.has(c.key));
}

/** Keeps the refusal people and agents know, with the reason behind it. */
export async function named<T>(code: string, run: () => Promise<T>) {
	try {
		return await run();
	} catch (e) {
		throw e instanceof OpError ? new OpError(e.status, `${code}: ${e.code}`) : e;
	}
}

/** Refuses an intent whose own check changes cannot join what is in force and already verified. */
export async function assertDerivable(ctx: DbContext, intent: string) {
	if (!(await changesOf(ctx, intent)).length) return;
	const intents = [...(await unobserved(ctx)), intent];
	await named('policy_review_required', async () =>
		checkChanges(ctx, await policyPlan(ctx, intents), intents)
	);
}

type Evidence = Parameters<typeof restore>[0] & {
	force: string;
	manifest: string;
	artifact: string;
	proof: string;
	readings: Reading[];
};

/**
 * What a release changes about the checks, as the signer reads it. Derived again every time and
 * compared with the set the snapshot was verified against. An old result that is missing or does not
 * belong to the recorded proof refuses the review.
 */
export async function releaseChecks(ctx: DbContext, snapshot: string): Promise<CheckChange[]> {
	const pins = await one(
		ctx.db.query<{ force: string; policy: string }>(
			'select s.policy as force,j.policy from delivery.stream s cross join delivery.snapshot j where j.id=$1',
			[snapshot]
		)
	);
	const intents = await unobserved(ctx, snapshot);
	if (pins.force === pins.policy && !(await changesOf(ctx, intents)).length) return [];
	const next = await policyPlan(ctx, intents);
	if (next.policy !== pins.policy) throw new OpError(400, 'policy_changed');
	const changes = await checkChanges(ctx, next, intents);
	const row = await one(
		ctx.db.query<Evidence>(
			`select ${ASSIGNMENT},j.manifest,j.artifact,j.proof,j.readings from delivery.snapshot j ${ASSIGNED} where j.id=$1`,
			[snapshot]
		)
	);
	const { proof, ordered } = verdicts(
		restore(row),
		row.readings,
		snapshot,
		row.manifest,
		row.artifact
	);
	if (proof !== row.proof) throw new OpError(400, 'old_result_changed');
	const results = new Map(ordered.map(({ key, ...result }) => [key, result]));
	return changes.map((c) => {
		if (!c.before?.key || c.skill !== 'Security') return c;
		const old = results.get(c.before.key);
		if (!old) throw new OpError(400, 'old_result_missing');
		return { ...c, old };
	});
}
