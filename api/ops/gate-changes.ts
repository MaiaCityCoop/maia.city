import { assertRevisionEditable } from './delivery';
// I-14: gate changes travel with an intent. Proposing records them; the plan of that PR (and of
// queued PRs ahead of it) measures them; the judge applies them at merge (api/judge.ts).
import type { CiClaims } from '../ci';
import type { GateDef } from '../gates';
import { appendTrace } from './intents';
import { recheck } from './judge-check';
import { OpError, type OpContext } from './registry';

/**
 * I-194: takes back an intent's proposed, unapplied change to one gate (a version or a
 * retirement), for a change proposed on the wrong intent. The version itself stays, so the right
 * intent can propose it; an applied change is the judge's history and is refused.
 */
export async function withdraw(ctx: OpContext, intent: string, gate: string) {
	const [w] = await ctx.db.query<{ txid: string }>(
		`DELETE FROM gate_change WHERE intent_id = $1 AND gate_id = $2 AND applied_at IS NULL
		 RETURNING pg_current_xact_id()::text AS txid`,
		[intent, gate]
	);
	if (!w) {
		const [applied] = await ctx.db.query(
			`SELECT 1 FROM gate_change WHERE intent_id = $1 AND gate_id = $2`,
			[intent, gate]
		);
		if (applied)
			throw new OpError(
				400,
				'applied: merged with its intent; retire the gate or define a new version'
			);
		throw new OpError(404, 'not_found');
	}
	const [g] = await ctx.db.query<{ name: string }>(
		`SELECT 'G-' || seq AS name FROM gate WHERE id = $1`,
		[gate]
	);
	await appendTrace(ctx, {
		about: [intent, gate],
		kind: 'note',
		title: `${g.name}: proposed version withdrawn`
	});
	await recheckOn(ctx, intent);
	return w.txid;
}

/**
 * I-295: a change to the gates an intent proposes changes its open work, as a todo does (I-166):
 * post its PR's check again, so a green check never stands over a version no run measured.
 */
async function recheckOn(ctx: OpContext, intent: string) {
	// Never fails the proposal: the next run posts the check anyway.
	await recheck(ctx, intent).catch(() => null);
}

/** Which intents' unapplied changes a run measures: its PR's, and in the queue those ahead. */
const MEASURED_BY = `i.pr_number = $1 OR ($2 AND i.queued_at IS NOT NULL)`;

export function proposedChanges(ctx: OpContext, ci: CiClaims) {
	return ctx.db.query<{ gate_id: string; def_hash: string | null }>(
		`SELECT c.gate_id, c.def_hash FROM gate_change c JOIN intent i ON i.id = c.intent_id
		 WHERE c.applied_at IS NULL AND (${MEASURED_BY}) ORDER BY c.at`,
		[ci.pr, ci.event === 'merge_group']
	);
}

/** The planned gates with the run's proposed changes laid over the active ones. */
export async function withChanges<T extends { gate_id: string }>(
	ctx: OpContext,
	ci: CiClaims,
	planned: T[],
	runnable: readonly string[]
): Promise<T[]> {
	if (ci.pr == null) return planned;
	return overlay(ctx, planned, await proposedChanges(ctx, ci), runnable);
}

/** I-268: an intent's own unapplied changes, as its PR's plan will measure them. */
export function changesOf(ctx: OpContext, intent: string) {
	return ctx.db.query<{ gate_id: string; def_hash: string | null }>(
		`SELECT gate_id, def_hash FROM gate_change WHERE intent_id = $1 AND applied_at IS NULL ORDER BY at`,
		[intent]
	);
}

/** Proposed changes laid over the planned gates: a version replaces the active one, a retirement drops it. */
export async function overlay<T extends { gate_id: string }>(
	ctx: OpContext,
	planned: T[],
	changes: { gate_id: string; def_hash: string | null }[],
	runnable: readonly string[]
): Promise<T[]> {
	const byGate = new Map(planned.map((g) => [g.gate_id, g]));
	const versions = changes.filter((c) => c.def_hash);
	// I-244: every proposed version is read in one statement.
	const rows = versions.length
		? await ctx.db.query<T & { def_hash: string }>(
				`SELECT g.id AS gate_id, 'G-' || g.seq AS name, g.title, d.def_hash, d.runner, d.spec, d.rule, d.source_hash
				 FROM gate g JOIN gate_def d ON d.gate_id = g.id
				 JOIN unnest($1::uuid[], $2::text[]) AS u(gate_id, def_hash)
				   ON g.id = u.gate_id AND d.def_hash = u.def_hash
				 WHERE d.runner = ANY($3::text[])`,
				[versions.map((c) => c.gate_id), versions.map((c) => c.def_hash), runnable]
			)
		: [];
	const found = new Map(rows.map((r) => [`${r.gate_id}:${r.def_hash}`, r]));
	for (const change of changes) {
		byGate.delete(change.gate_id);
		const row = change.def_hash ? found.get(`${change.gate_id}:${change.def_hash}`) : undefined;
		if (row) byGate.set(change.gate_id, row);
	}
	return [...byGate.values()];
}

/** I-190: a version carries the words it was proposed with; activation copies them. */
export async function storeVersion(
	ctx: OpContext,
	gate: string,
	def: GateDef,
	def_hash: string,
	title: string,
	description: string | undefined
) {
	const [w] = await ctx.db.query<{ txid: string }>(
		`INSERT INTO gate_def (def_hash, gate_id, runner, spec, rule, tolerance, source_hash, created_by,
		   title, description)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		 ON CONFLICT (gate_id, def_hash) DO UPDATE SET title = excluded.title,
		   description = coalesce(excluded.description, gate_def.description)
		 RETURNING pg_current_xact_id()::text AS txid`,
		[
			def_hash,
			gate,
			def.runner,
			JSON.stringify(def.spec),
			def.rule,
			def.tolerance,
			def.source_hash,
			ctx.user.name,
			title,
			description ?? null
		]
	);
	return w.txid;
}

// One write, trace and judge recheck per set of proposals. A retirement
// has no replacement definition and does not add a new requirement.
export async function proposeBatch(
	ctx: OpContext,
	intent: string,
	changes: { gate: string; def_hash: string | null }[]
) {
	if (!changes.length) throw Error('Empty proposal');
	await assertRevisionEditable(ctx, intent);
	const [w] = await ctx.db.query<{ txid: string }>(
		`
 WITH batch AS (SELECT gate,def_hash FROM jsonb_to_recordset($2::jsonb) AS b(gate uuid,def_hash text)),
 refs AS (INSERT INTO ref(from_id,rel,to_id) SELECT $1,'requires',gate FROM batch WHERE def_hash IS NOT NULL ON CONFLICT DO NOTHING),
 changed AS (INSERT INTO gate_change(intent_id,gate_id,def_hash,proposed_by)
 SELECT $1,gate,def_hash,$3 FROM batch
 ON CONFLICT(intent_id,gate_id) DO UPDATE SET def_hash=excluded.def_hash, proposed_by=excluded.proposed_by,at=now(),applied_at=null RETURNING gate_id)
 SELECT pg_current_xact_id()::text as txid FROM changed LIMIT 1`,
		[intent, JSON.stringify(changes), ctx.user.name]
	);
	await appendTrace(ctx, {
		about: [intent, ...changes.map((c) => c.gate)],
		kind: 'note',
		title:
			changes.length === 1
				? changes[0].def_hash
					? 'Gate version proposed'
					: 'Gate retirement proposed'
				: changes.length + ' gate versions proposed',
		description: changes.map((c) => c.gate + ' ' + (c.def_hash ?? 'retire')).join('\n')
	});
	await recheckOn(ctx, intent);
	return w.txid;
}
