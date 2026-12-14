import { assertRevisionEditable } from './delivery';
import type { GateDef } from '../gates';
import { appendTrace } from './trace';
import { OpError, type DbContext, type OpContext } from './registry';
import { mustContain } from './submission';

/**
 * The checks an intent proposes belong to its verified commit until that is live. A repair that takes
 * its place and fails leaves that commit in the verified tree, so it does not free them either.
 */
async function assertChecksEditable(ctx: OpContext, intent: string) {
	await assertRevisionEditable(ctx, intent);
	if (await mustContain(ctx, intent)) throw new OpError(400, 'revision_pinned');
}

/**
 * SQL: the intents whose checks wait for a release: submitted, or part of the verified base. A commit
 * in the base stays there even when a later one of its intent took its place and failed (I-462).
 */
export const WAITING_INTENTS = `(SELECT r.intent FROM delivery.change r WHERE r.state IN ('ready','checking','verified')
 UNION SELECT (m->>'intent')::uuid FROM jsonb_array_elements(delivery.members_through(9223372036854775807)) m)`;

/**
 * I-194: takes back an intent's proposed, unapplied change to one gate (a version or a
 * retirement), for a change proposed on the wrong intent. The version itself stays, so the right
 * intent can propose it; an applied change is the judge's history and is refused.
 */
export async function withdraw(ctx: OpContext, intent: string, gate: string) {
	await assertChecksEditable(ctx, intent);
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
	return w.txid;
}

/** I-268: the unapplied changes of intents, in the order of the intents. */
export function changesOf(ctx: DbContext, intents: string | string[]) {
	return ctx.db.query<{ intent: string; gate_id: string; def_hash: string | null }>(
		`SELECT intent_id AS intent, gate_id, def_hash FROM gate_change
		 WHERE intent_id = ANY($1::uuid[]) AND applied_at IS NULL
		 ORDER BY array_position($1::uuid[], intent_id), at`,
		[[intents].flat()]
	);
}

/** Proposed changes laid over the planned gates: a version replaces the active one, a retirement drops it. */
export async function overlay<T extends { gate_id: string }>(
	ctx: DbContext,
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

/**
 * I-467: the words of a check are what the signer reads, so they are signed or they stay. A version
 * in force, or one a submitted intent carries, keeps the title and description it has.
 */
async function keepWords(
	ctx: OpContext,
	gate: string,
	def_hash: string,
	title: string,
	description: string | undefined
) {
	const [fixed] = await ctx.db.query(
		`SELECT 1 FROM gate_def d WHERE d.gate_id=$1 AND d.def_hash=$2
 AND (d.title IS DISTINCT FROM $3 OR ($4::text IS NOT NULL AND d.description IS DISTINCT FROM $4))
 AND (EXISTS (SELECT 1 FROM gate_change c WHERE c.gate_id=d.gate_id AND c.def_hash=d.def_hash
   AND c.applied_at IS NULL AND c.intent_id IN ${WAITING_INTENTS})
  OR EXISTS (SELECT 1 FROM gate g WHERE g.id=d.gate_id AND g.state='active' AND g.def_hash=d.def_hash
   AND EXISTS (SELECT 1 FROM delivery.stream)))`,
		[gate, def_hash, title, description ?? null]
	);
	if (fixed) throw new OpError(400, 'words_in_force: new words need a new version of the check');
}

/** I-190: a version carries the words it was proposed with; activation copies them. */
export async function storeVersion(
	ctx: OpContext,
	gate: string,
	def: GateDef,
	def_hash: string,
	title: string,
	description: string | undefined,
	preserveWords = false
) {
	if (!preserveWords) await keepWords(ctx, gate, def_hash, title, description);
	const [w] = await ctx.db.query<{ txid: string }>(
		`WITH stored AS (INSERT INTO gate_def (def_hash, gate_id, runner, spec, rule, tolerance, source_hash, created_by,
		   title, description)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		 ON CONFLICT (gate_id, def_hash) DO UPDATE SET title = excluded.title,
		   description = coalesce(excluded.description, gate_def.description)
		 WHERE NOT $11::boolean) SELECT pg_current_xact_id()::text AS txid`,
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
			description ?? null,
			preserveWords
		]
	);
	return w.txid;
}

// One write and trace per set of proposals. A retirement
// has no replacement definition and does not add a new requirement.
export async function propose(
	ctx: OpContext,
	intent: string,
	changes: { gate: string; def_hash: string | null }[]
) {
	if (!changes.length) throw Error('Empty proposal');
	await assertChecksEditable(ctx, intent);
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
	return w.txid;
}
