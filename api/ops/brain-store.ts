// I-97 The brain's store helpers: every database call of the brain lives under api/ops (G-34), and
// later brains (recall, consolidation, wake, view) build on these rather than repeat them.
import { agentName } from '../principal';
import * as z from 'zod';
import type { Memory } from '../brain';
import { reconsolidate } from '../brain';
import { OpError, type OpContext, one } from './registry';
import { authorize } from '../access';
import { transaction } from './tx';

/** A query inside one transaction. */
export type Q = <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<R[]>;

/** I-181: every column of a brain_memory row, named (no SELECT *): plain, and as m.<column>. */
const MEMORY_FIELDS =
	'id, content, content_at_encoding, context, impact, impact_source, kind, domain, tags, confidence, salience, strength, stability, accessibility, state, archive_reason, archived_at, standing, lesson, supersedes, superseded_by, project, session, agent, person, created_at, last_accessed, access_count, reconsolidation_count, words'.split(
		', '
	);
export const MEMORY_ROW = MEMORY_FIELDS.join(', ');
export const M_MEMORY_ROW = MEMORY_FIELDS.map((c) => `m.${c}`).join(', ');

/** Runs fn in one transaction: a failed write leaves nothing. Inside one already, it joins it. */
export const tx = <T>(ctx: OpContext, fn: (q: Q) => Promise<T>): Promise<T> =>
	transaction(ctx, (t) => fn((sql, params) => t.db.query(sql, params) as never));

/** Who writes: the agent's client and the person it acts for. */
export const author = (ctx: OpContext) => ({
	agent: ctx.user.agent ? (agentName(ctx.user) ?? ctx.user.name) : '',
	person: ctx.user.name
});
export const sessionOf = (ctx: OpContext, given?: string) =>
	given ?? ctx.user.session ?? `user:${ctx.user.id}`;

/**
 * The once-per-session reinforcement claim. Without a session id the claim lasts a UTC day, not
 * for ever: a reader with no session is still reinforced again tomorrow (I-111, B10).
 */
export const claimOf = (ctx: OpContext, given?: string) =>
	given ?? ctx.user.session ?? `user:${ctx.user.id}:${new Date().toISOString().slice(0, 10)}`;

/** Every op but maintenance marks today as lived: the brain's clock runs on activity. */
export const live = (ctx: OpContext) =>
	ctx.db.query(
		`INSERT INTO brain_lived_day (day) VALUES ((now() AT TIME ZONE 'utc')::date)
		 ON CONFLICT DO NOTHING`
	);

export const SHOWN = `m.id, m.content, m.context, m.impact, m.kind, m.domain, m.tags, m.state, m.standing,
	m.project, m.agent, m.person, m.created_at, m.last_accessed, m.access_count`;

/**
 * The current memory an id names: a memory or note id, followed along corrections to the live
 * version. Forgotten ones are not found; faded ones (decay) are.
 */
export async function current(q: Q, id: string): Promise<Memory> {
	const start = await one(
		q<{ id: string }>(
			`SELECT id FROM brain_memory WHERE id = $1
		 UNION ALL SELECT memory_id FROM brain_note WHERE id = $1`,
			[id]
		)
	);
	// I-244: the live version along corrections, followed in one statement.
	const [m] = await q<Memory>(
		`WITH RECURSIVE ahead AS (
		   SELECT id, superseded_by, 0 AS depth FROM brain_memory WHERE id = $1
		   UNION ALL SELECT n.id, n.superseded_by, ahead.depth + 1 FROM brain_memory n
		     JOIN ahead ON n.id = ahead.superseded_by)
		 SELECT ${MEMORY_ROW} FROM brain_memory
		 WHERE id = (SELECT id FROM ahead ORDER BY depth DESC LIMIT 1)`,
		[start.id]
	);
	if (!m || m.archive_reason === 'forgotten') throw new OpError(404, 'not_found');
	return m;
}

/** I-110: a person's standing rule is theirs; no agent replaces, removes or rewrites it. */
export function mayChange(ctx: OpContext, m: Memory) {
	if (m.standing && m.agent === '') authorize(ctx.user, 'brain.person_rule');
}

/**
 * Reinforces memories shown to a reader, at most once per session each, and links the first 15
 * of them co_activated (never supports). Writes no version. Every memory shown wakes, claimed or
 * not: a dormant or faded (decay) one comes back (I-111, B10). A forgotten or corrected one never
 * does, even when a forget or correction commits while the reader was being ranked (B12).
 */
export async function reinforce(q: Q, session: string, ids: string[]) {
	// I-244: claim, read and reinforce the set in three statements, not three per memory.
	const won = new Set(
		(
			await q<{ memory_id: string }>(
				`INSERT INTO brain_reinforcement (session, memory_id)
				 SELECT $1, unnest($2::uuid[]) ON CONFLICT DO NOTHING RETURNING memory_id`,
				[session, ids]
			)
		).map((c) => c.memory_id)
	);
	const claimed = [...new Set(ids)].filter((id) => won.has(id));
	const shown = claimed.length
		? await q<Memory & { links: number }>(
				`SELECT ${MEMORY_ROW}, (SELECT count(*)::int FROM brain_link l
				   WHERE l.source_id = brain_memory.id OR l.target_id = brain_memory.id) AS links
				 FROM brain_memory WHERE id = ANY($1::uuid[])`,
				[claimed]
			)
		: [];
	if (shown.length)
		await q(
			`UPDATE brain_memory m SET strength = u.strength, stability = u.stability,
			   accessibility = u.accessibility, reconsolidation_count = u.reconsolidation_count,
			   access_count = m.access_count + 1, last_accessed = now()
			 FROM jsonb_to_recordset($1::jsonb) AS u(id uuid, strength float8, stability float8,
			   accessibility float8, reconsolidation_count int)
			 WHERE m.id = u.id AND (m.archive_reason IS NULL OR m.archive_reason = 'decay')`,
			[
				JSON.stringify(
					shown.map((m) => {
						const r = reconsolidate(m, m.links);
						return {
							id: m.id,
							strength: r.strength,
							stability: r.stability,
							accessibility: r.accessibility,
							reconsolidation_count: r.reconsolidation_count
						};
					})
				)
			]
		);
	await q(
		`UPDATE brain_memory SET state = 'active', archive_reason = NULL, archived_at = NULL,
		 accessibility = greatest(accessibility, 0.8)
		 WHERE id = ANY($1::uuid[]) AND (state = 'dormant' OR archive_reason = 'decay')`,
		[ids]
	);
	const together = claimed.slice(0, 15);
	for (let i = 0; i < together.length; i++)
		for (const other of together.slice(i + 1)) await coActivate(q, together[i], other);
}

/**
 * Forgets a memory and every earlier version of it: archived as forgotten, never back by id or by
 * words, nothing hard-deleted; their notes go too. With lessons, a lesson that only these
 * memories taught goes with them (I-101); a verdict of "no longer true" keeps lessons (I-111, B9),
 * as what the memory taught can outlive the fact. Returns the ids forgotten.
 */
export async function forgetChain(q: Q, memory: string, o: { lessons: boolean }) {
	const chain = await q<{ id: string }>(
		`WITH RECURSIVE back AS (
		   SELECT id, supersedes FROM brain_memory WHERE id = $1
		   UNION ALL SELECT p.id, p.supersedes FROM brain_memory p JOIN back ON p.id = back.supersedes)
		 SELECT id FROM back`,
		[memory]
	);
	const ids = chain.map((c) => c.id);
	await q(
		`UPDATE brain_memory SET state = 'archived', archive_reason = 'forgotten',
		 archived_at = coalesce(archived_at, now()) WHERE id = ANY($1)`,
		[ids]
	);
	await q(`UPDATE brain_note SET status = 'forgotten' WHERE memory_id = ANY($1)`, [ids]);
	if (o.lessons)
		await q(
			`UPDATE brain_memory s SET state = 'archived', archive_reason = 'forgotten',
			 archived_at = now() WHERE s.lesson AND s.archive_reason IS DISTINCT FROM 'forgotten'
			   AND EXISTS (SELECT 1 FROM brain_link l WHERE l.target_id = s.id
			     AND l.relation = 'distilled_into' AND l.source_id = ANY($1))
			   AND NOT EXISTS (SELECT 1 FROM brain_link l JOIN brain_memory t ON t.id = l.source_id
			     WHERE l.target_id = s.id AND l.relation = 'distilled_into'
			       AND t.archive_reason IS DISTINCT FROM 'forgotten')`,
			[ids]
		);
	return ids;
}

/** One co_activated link per pair, stored in id order: 0.3 new, +0.1 each time again, cap 1. */
export const coActivate = (q: Q, a: string, b: string) =>
	q(
		`INSERT INTO brain_link (source_id, target_id, relation, strength, formed_by)
		 VALUES (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), 'co_activated', 0.3, 'retrieval')
		 ON CONFLICT (source_id, target_id, relation)
		 DO UPDATE SET strength = least(1, brain_link.strength + 0.1)`,
		[a, b]
	);

/** Input pieces every brain op shares: words that are not blank, ids, a project and a session. */
export const text = (max: number) =>
	z
		.string()
		.max(max)
		.refine((s) => s.trim() !== '', 'empty');
export const project = z.string().min(1).max(200);
export const session = z.string().min(1).max(256).optional();
export const id = z.uuid();
