// I-101 Brain 5: the shared brain keeps itself. Decay, linking and lessons run when due (every 4
// hours, deep once a day) under one try-lock, so overlapping calls do the work once. No model and
// no network: links come from shared words, and a lesson is a faded memory's own agent-written
// impact, word for word. The opt-in jobs (dream, own hour, day's work) exist switched off; only a
// person may switch one on, and only with a budget.
import * as z from 'zod';
import {
	distinctive,
	due,
	linkable,
	linkStrength,
	sameLesson,
	UPKEEP,
	writtenLesson,
	type Depth
} from '../brain';
import { decayStep, livedHours } from '../brain';
import type { Memory } from '../brain';
import type { Embedder } from '../brain';
import { askPass } from './brain-ask';
import { indexPending, INDEX } from './brain-recall';
import { tx, type Q, M_MEMORY_ROW } from './brain-store';
import { defineOp, OpError, type OpContext } from './registry';
import { offsetOf, paged, PAGING } from './page';

const livedDays = async (q: Q) => {
	const days = await q<{ day: string }>(`SELECT day::text AS day FROM brain_lived_day`);
	return new Set(days.map((d) => d.day));
};

/** One decay pass over every active and dormant memory that is not standing (Brain 1's law). */
export async function decayPass(q: Q, now: Date) {
	const lived = await livedDays(q);
	const [last] = await q<{ at: string | null }>('SELECT max(at) AS at FROM brain_cycle');
	const windowH = last.at ? livedHours(new Date(last.at), now, lived) : Infinity;
	const rows = await q<Memory & { links: number }>(
		`SELECT ${M_MEMORY_ROW}, (SELECT count(*)::int FROM brain_link l
		   WHERE l.source_id = m.id OR l.target_id = m.id) AS links
		 FROM brain_memory m WHERE m.state IN ('active', 'dormant') AND NOT m.standing`
	);
	const stats = { seen: rows.length, changed: 0, dormant: 0, archived: 0 };
	const moved: {
		id: string;
		accessibility: number;
		strength: number;
		stability: number;
		state: string;
	}[] = [];
	for (const m of rows) {
		const ageH = livedHours(new Date(m.last_accessed), now, lived);
		const d = decayStep(m, { ageH, windowH, links: m.links });
		const same =
			d.accessibility === m.accessibility &&
			d.strength === m.strength &&
			d.stability === m.stability &&
			d.state === m.state;
		if (same) continue;
		stats.changed++;
		if (d.state !== m.state) stats[d.state as 'dormant' | 'archived']++;
		moved.push({ id: m.id, ...d });
	}
	// I-244: every changed memory in one statement.
	if (moved.length)
		await q(
			`UPDATE brain_memory m SET accessibility = u.accessibility, strength = u.strength,
			   stability = u.stability, state = u.state,
			   archive_reason = CASE WHEN u.state = 'archived' THEN 'decay' END,
			   archived_at = CASE WHEN u.state = 'archived' THEN now() END
			 FROM jsonb_to_recordset($1::jsonb)
			   AS u(id uuid, accessibility float8, strength float8, stability float8, state text)
			 WHERE m.id = u.id`,
			[
				JSON.stringify(
					moved.map((d) => ({
						id: d.id,
						accessibility: d.accessibility,
						strength: d.strength,
						stability: d.stability,
						state: d.state
					}))
				)
			]
		);
	return stats;
}

type Row = { id: string; content: string; tags: string[] };

/** Links up to cap active memories with few links to others that share their words. */
async function linkPass(e: Embedder | null, q: Q, cap: number) {
	const rows = await q<Row>(
		`SELECT m.id, m.content, m.tags FROM brain_memory m
		 WHERE m.state = 'active' AND (SELECT count(*) FROM brain_link l
		   WHERE l.source_id = m.id OR l.target_id = m.id) < $1
		 ORDER BY m.created_at DESC LIMIT $2`,
		[UPKEEP.maxLinks, cap]
	);
	let made = 0;
	for (const m of rows) made += await linkOne(q, m);
	made += await meaningLinks(e, q, rows);
	return made;
}

/**
 * Links a memory to others that share its words: at upkeep on 0.3 overlap (consolidation), at
 * capture on 0.2 (encoding). Never archived ones, never supports, at most 5 new links.
 */
export async function linkOne(
	q: Q,
	m: Row,
	how: { min: number; formedBy: string } = { min: UPKEEP.minOverlap, formedBy: 'consolidation' }
) {
	const words = distinctive(m.content);
	if (words.length < UPKEEP.minShared) return 0;
	const found = await q<Row>(
		`SELECT c.id, c.content, c.tags FROM brain_memory c
		 WHERE c.id <> $1 AND c.state = 'active' AND c.words @@ to_tsquery('simple', $2)
		   AND NOT EXISTS (SELECT 1 FROM brain_link l WHERE (l.source_id = $1 AND l.target_id = c.id)
		     OR (l.source_id = c.id AND l.target_id = $1))
		 ORDER BY ts_rank(c.words, to_tsquery('simple', $2)) DESC LIMIT $3`,
		[m.id, words.join(' | '), UPKEEP.candidates]
	);
	const picks = found
		.filter((c) => linkable(m.content, c.content, how.min))
		.slice(0, UPKEEP.newLinksPerMemory);
	for (const c of picks) await coLink(q, m.id, c.id, linkStrength(m.tags, c.tags), how.formedBy);
	return picks.length;
}

const coLink = (q: Q, a: string, b: string, strength: number, formedBy: string) =>
	q(
		`INSERT INTO brain_link (source_id, target_id, relation, strength, formed_by)
		 VALUES (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), 'co_activated', $3, $4)
		 ON CONFLICT DO NOTHING`,
		[a, b, strength, formedBy]
	);

/**
 * I-112: links by meaning (spec 7.2). Memories missing vectors are embedded first; then each links to unlinked active memories whose best passage cosine to it reaches 0.7.
 * Without an embedder, nothing.
 */
async function meaningLinks(e: Embedder | null, q: Q, rows: Row[]) {
	const model = e?.model;
	if (!model || !rows.length) return 0;
	await indexPending(e, q, INDEX.upkeep);
	// I-244: every row's nearest in one statement. Each row keeps its first new partners in order,
	// skipping a pair an earlier row of this pass already linked (as one query per row would see).
	const near = await q<{ src: string; id: string; tags: string[] }>(
		`SELECT x.src, n.id, n.tags FROM unnest($1::uuid[]) WITH ORDINALITY AS x(src, ord)
		 CROSS JOIN LATERAL (
		   SELECT o.item_id AS id, c.tags, max(1 - (o.embedding <=> p.embedding)) AS cos
		   FROM brain_passage p
		   JOIN brain_passage o ON o.model = p.model AND o.dims = p.dims AND o.item_id <> p.item_id
		   JOIN brain_memory c ON c.id = o.item_id AND c.state = 'active'
		   WHERE p.item_id = x.src AND p.model = $2
		     AND NOT EXISTS (SELECT 1 FROM brain_link l WHERE (l.source_id = x.src AND l.target_id = c.id)
		       OR (l.source_id = c.id AND l.target_id = x.src))
		   GROUP BY o.item_id, c.tags HAVING max(1 - (o.embedding <=> p.embedding)) >= $3
		   ORDER BY max(1 - (o.embedding <=> p.embedding)) DESC LIMIT $4
		 ) n ORDER BY x.ord, n.cos DESC`,
		[rows.map((m) => m.id), model, UPKEEP.meaningFloor, UPKEEP.newLinksPerMemory + rows.length]
	);
	const linked = new Set<string>();
	const pair = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);
	let made = 0;
	for (const m of rows) {
		const picks = near
			.filter((c) => c.src === m.id && !linked.has(pair(m.id, c.id)))
			.slice(0, UPKEEP.newLinksPerMemory);
		for (const c of picks) {
			linked.add(pair(m.id, c.id));
			await coLink(q, m.id, c.id, linkStrength(m.tags, c.tags), 'consolidation');
		}
		made += picks.length;
	}
	return made;
}

/**
 * Faded agent memories teach: one with an agent-written impact makes that impact a lesson, or
 * reinforces the same lesson, once; it then carries a distilled_into link and never teaches again.
 */
async function teachPass(q: Q, now: Date, cap: number) {
	const lived = await livedDays(q);
	const rows = await q<Memory>(
		`SELECT ${M_MEMORY_ROW} FROM brain_memory m
		 WHERE m.state = 'active' AND NOT m.standing AND NOT m.lesson AND m.agent <> ''
		   AND m.accessibility < $1 AND NOT EXISTS (SELECT 1 FROM brain_link l
		     WHERE l.source_id = m.id AND l.relation = 'distilled_into')
		 ORDER BY m.accessibility, m.created_at LIMIT $2`,
		[UPKEEP.teachBelow, cap]
	);
	const stats = { lessons: 0, reinforced: 0, awaiting_impact: 0 };
	for (const m of rows) {
		if (livedHours(new Date(m.created_at), now, lived) < UPKEEP.teachAfterLivedH) continue;
		if (!m.impact.trim()) stats.awaiting_impact++;
		if (!writtenLesson(m)) continue;
		const made = await teach(q, m);
		stats[made ? 'lessons' : 'reinforced']++;
	}
	return stats;
}

/** Teaches one memory; true when it made a new lesson, false when it reinforced one. */
async function teach(q: Q, m: Memory) {
	const lessons = await q<{ id: string; content: string }>(
		`SELECT id, content FROM brain_memory WHERE lesson AND state <> 'archived'`
	);
	const same = lessons.find((l) => sameLesson(l.content, m.impact));
	let lesson = same?.id;
	if (lesson)
		await q(
			`UPDATE brain_memory SET strength = least(1, strength + 0.1),
			 stability = least(1, stability + 0.05) WHERE id = $1`,
			[lesson]
		);
	else
		[{ id: lesson }] = await q<{ id: string }>(
			`INSERT INTO brain_memory (content, content_at_encoding, impact_source, kind, domain, tags,
			 confidence, salience, strength, stability, accessibility, lesson, project, agent, person)
			 SELECT impact, impact, 'agent', 'procedural', domain,
			   tags || '["lesson", "distilled"]'::jsonb, confidence, salience, 0.8, 0.8, 0.5, true,
			   project, agent, person
			 FROM brain_memory WHERE id = $1 RETURNING id`,
			[m.id]
		);
	await q(
		`INSERT INTO brain_link (source_id, target_id, relation, strength, formed_by)
		 VALUES ($1, $2, 'distilled_into', $3, 'consolidation')`,
		[m.id, lesson, same ? 0.85 : 0.9]
	);
	return !same;
}

/**
 * Runs the cycle that is due (or the one forced), once even when called twice at the same time.
 * Returns { ran: depth | null, ... stats }. The opt-in jobs never run from here while switched off.
 */
export async function upkeep(ctx: OpContext, force?: Depth) {
	const cycle = await tx(ctx, async (q) => {
		const [{ locked }] = await q<{ locked: boolean }>(
			`SELECT pg_try_advisory_xact_lock(hashtext('brain_upkeep')) AS locked`
		);
		if (!locked) return { ran: null as Depth | null, busy: true };
		const now = new Date();
		const [last] = await q<{ shallow: string | null; deep: string | null }>(
			`SELECT max(at) FILTER (WHERE depth = 'shallow') AS shallow,
			   max(at) FILTER (WHERE depth = 'deep') AS deep FROM brain_cycle`
		);
		const depth =
			force ??
			due(
				last.shallow ? new Date(last.shallow) : null,
				last.deep ? new Date(last.deep) : null,
				now
			);
		if (!depth) return { ran: null as Depth | null };
		const caps = UPKEEP[depth];
		const decay = await decayPass(q, now);
		const linked = await linkPass(ctx.ports.embedder, q, caps.link);
		const taught = await teachPass(q, now, caps.teach);
		const asked = await askPass(q, now, await livedDays(q));
		// Meaning catches up here too, long memories included: recall takes only short ones (B6).
		const indexed = await indexPending(ctx.ports.embedder, q, INDEX.upkeep);
		const stats = { decay, linked, ...taught, asked, indexed };
		await q('INSERT INTO brain_cycle (depth, stats) VALUES ($1, $2)', [
			depth,
			JSON.stringify(stats)
		]);
		return { ran: depth as Depth, ...stats };
	});
	// I-112: the server runs no job and calls no model; dreaming and quiet hours happen in a
	// dedicated Claude session (the Dreamer), which reads brain.dream_material.
	return { ...cycle, jobs_ran: [] as string[] };
}

/** I-123: dreaming is always on and is no job a person switches; these two stay opt-in. */
const JOBS = ['own_hour', 'days_work'] as const;

export const brainUpkeepOps = [
	defineOp({
		name: 'brain.upkeep',
		kind: 'mutation',
		description:
			"Run the brain's upkeep now: decay on the lived clock, linking by shared words (co_activated, never supports) and lessons from faded agent memories (the memory's own impact, word for word, once). depth shallow or deep (deep looks at more memories); without depth it runs only what is due, as the 4-hourly schedule does. It also asks questions the agent answers with brain.reflect, and links by meaning when an embedder is set. Writes no words of its own and calls no model; the opt-in jobs run in a dedicated Claude session (the Dreamer), not here. Returns { ran, decay, linked, lessons, reinforced, awaiting_impact, asked, jobs_ran }.",
		input: z.object({ depth: z.enum(['shallow', 'deep']).optional() }),
		run: (ctx, i) => upkeep(ctx, i.depth)
	}),
	defineOp({
		name: 'brain.jobs',
		kind: 'query',
		description:
			"The brain's opt-in jobs (own_hour, days_work): whether each is on, its spend limit and what it has spent, in cents. Both start off with no budget. Dreaming is not among them: it is always on (I-123)." +
			PAGING(50),
		input: z.object(paged(50, 100)),
		run: (ctx, i) =>
			ctx.db.query(
				`SELECT job, enabled, spend_limit_cents, spent_cents, changed_by, changed_at
				 FROM brain_job ORDER BY job LIMIT $1 OFFSET $2`,
				[i.limit, offsetOf(i.cursor)]
			)
	}),
	defineOp({
		name: 'brain.job_set',
		kind: 'mutation',
		description:
			'Switch an opt-in brain job on or off and set its spend limit in cents. Only a person may: an agent is refused (person_only). Switching on needs a spend limit above 0.',
		input: z.object({
			job: z.enum(JOBS),
			enabled: z.boolean(),
			spend_limit_cents: z.number().int().min(0).max(100_000)
		}),
		run: async (ctx, i) => {
			if (i.enabled && i.spend_limit_cents <= 0) throw new OpError(400, 'bad_input: spend_limit');
			await ctx.db.query(
				`UPDATE brain_job SET enabled = $2, spend_limit_cents = $3, changed_by = $4,
				 changed_at = now() WHERE job = $1`,
				[i.job, i.enabled, i.spend_limit_cents, ctx.user.name]
			);
			return { job: i.job, enabled: i.enabled, spend_limit_cents: i.spend_limit_cents };
		}
	}),
	defineOp({
		name: 'brain.checks',
		kind: 'query',
		description:
			'Read-only health of the shared brain: when upkeep last ran and whether it is overdue (no cycle for 8 hours), memories without their note or notes without their memory, links and beliefs that touch forgotten memories, lessons whose every teacher is forgotten, and which opt-in jobs are on. Changes nothing, not even the lived clock.',
		input: z.object({}),
		run: async (ctx) => {
			const [r] = await ctx.db.query<Record<string, unknown>>(
				`SELECT
				  (SELECT max(at) FROM brain_cycle) AS last_cycle_at,
				  (SELECT count(*)::int FROM brain_memory m WHERE NOT m.lesson
				     AND NOT EXISTS (SELECT 1 FROM brain_note n WHERE n.memory_id = m.id)) AS broken_pairs,
				  (SELECT count(*)::int FROM brain_link l JOIN brain_memory m
				     ON m.id IN (l.source_id, l.target_id) WHERE m.archive_reason = 'forgotten'
				       AND l.relation <> 'supersedes' AND l.relation <> 'distilled_into') AS links_to_forgotten,
				  (SELECT count(*)::int FROM brain_belief b JOIN brain_memory m ON m.id = b.rests_on
				     WHERE b.status = 'active' AND m.archive_reason = 'forgotten') AS beliefs_on_forgotten,
				  (SELECT count(*)::int FROM brain_memory s WHERE s.lesson AND s.state <> 'archived'
				     AND NOT EXISTS (SELECT 1 FROM brain_link l JOIN brain_memory t ON t.id = l.source_id
				       WHERE l.target_id = s.id AND l.relation = 'distilled_into'
				         AND t.archive_reason IS DISTINCT FROM 'forgotten')) AS orphan_lessons,
				  (SELECT coalesce(json_agg(job ORDER BY job), '[]') FROM brain_job WHERE enabled) AS jobs_on`
			);
			const at = r.last_cycle_at ? new Date(r.last_cycle_at as string) : null;
			const hours = at ? (Date.now() - at.getTime()) / 3_600_000 : null;
			return {
				...r,
				hours_since_cycle: hours,
				overdue: hours === null || hours >= UPKEEP.overdueH
			};
		}
	})
];
