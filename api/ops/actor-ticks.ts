// I-267: an actor's periodic work is a tick message the engine's schedule keeps (api/routes/jobs.ts
// runs it after each pass of /jobs/actors). Billing's hourly reconcile and the brain's upkeep tick so.
import { ticking } from '../actors';
import { config } from '../config';
import type { Tick } from '../watch';
import type { OpContext } from './registry';

/**
 * I-267: periodic work is a tick. Each ticking kind keeps one pending `tick` message (key main), due
 * every_s after its last handled tick (at once the first time). It carries the deployed commit; for
 * a kind that ticks on deploy, a pending tick that carries another one comes due now, so a deploy is
 * seen on the next pass. Run by
 * the schedule after its pass; says how many ticks it put in or brought forward.
 */
export async function keepTicks(ctx: OpContext) {
	const kinds = ticking();
	if (!kinds.length) return 0;
	const commit = config.commit;
	const moved = await ctx.db.query(
		`UPDATE actor_message SET payload = jsonb_build_object('commit', $2::text), deliver_at = now()
		 WHERE kind = ANY($1::text[]) AND key = 'main' AND type = 'tick' AND handled_at IS NULL
		   AND payload->>'commit' IS DISTINCT FROM $2::text
		 RETURNING id`,
		[kinds.filter((k) => k.deploy).map((k) => k.kind), commit]
	);
	const added = await ctx.db.query(
		`INSERT INTO actor_message (id, kind, key, type, payload, deliver_at, correlation)
		 SELECT k.id, k.kind, 'main', 'tick', jsonb_build_object('commit', $4::text),
		        coalesce((SELECT max(m.handled_at) FROM actor_message m
		                  WHERE m.kind = k.kind AND m.key = 'main' AND m.type = 'tick')
		                 + make_interval(secs => k.every_s), now()),
		        k.id
		 FROM unnest($1::uuid[], $2::text[], $3::float8[]) AS k(id, kind, every_s)
		 WHERE NOT EXISTS (SELECT 1 FROM actor_message p WHERE p.kind = k.kind AND p.key = 'main'
		                   AND p.type = 'tick' AND p.handled_at IS NULL)
		 RETURNING id`,
		[
			kinds.map(() => crypto.randomUUID()),
			kinds.map((k) => k.kind),
			kinds.map((k) => k.every_s),
			commit
		]
	);
	return moved.length + added.length;
}

/**
 * I-473: each ticking kind as the watch reads it, from the inbox alone: its last good tick, its
 * first tick and the newest error since the last good one. No new log.
 */
export async function tickFacts(ctx: OpContext): Promise<Tick[]> {
	const kinds = ticking();
	if (!kinds.length) return [];
	const rows = await ctx.db.query<{
		kind: string;
		every_s: number;
		last_ok: string | null;
		first: string | null;
		error: string | null;
	}>(
		`SELECT k.kind, k.every_s, ok.last_ok, f.first, e.error
		 FROM unnest($1::text[], $2::float8[]) AS k(kind, every_s)
		 CROSS JOIN LATERAL (
		   SELECT max(m.handled_at) AS last_ok FROM actor_message m
		   WHERE m.kind = k.kind AND m.key = 'main' AND m.type = 'tick'
		     AND m.handled_at IS NOT NULL AND m.error IS NULL) ok
		 CROSS JOIN LATERAL (
		   SELECT min(m.deliver_at) AS first FROM actor_message m
		   WHERE m.kind = k.kind AND m.key = 'main' AND m.type = 'tick') f
		 LEFT JOIN LATERAL (
		   SELECT m.error FROM actor_message m
		   WHERE m.kind = k.kind AND m.key = 'main' AND m.type = 'tick' AND m.error IS NOT NULL
		     AND (ok.last_ok IS NULL OR coalesce(m.handled_at, m.deliver_at) > ok.last_ok)
		   ORDER BY m.seq DESC LIMIT 1) e ON true`,
		[kinds.map((k) => k.kind), kinds.map((k) => k.every_s)]
	);
	const ms = (at: string | null) => (at === null ? null : new Date(at).getTime());
	return rows.map((r) => ({
		kind: r.kind,
		every_s: Number(r.every_s),
		last_ok: ms(r.last_ok),
		first: ms(r.first),
		error: r.error
	}));
}
