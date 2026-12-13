// I-97 Brain 1: one shared brain for every agent, on Postgres. The store and its laws after the
// mnemos-mcp architecture (spec brain-engine.md), as our own code. The server never writes in an
// agent's voice: every word stored here arrived in an op's input. Beliefs move only by a verdict.
// Every row records the agent (OAuth client) and person who wrote it.
import * as z from 'zod';
import { UPKEEP } from '../brain';
import { classify, importance, initialDynamics } from '../brain';
import {
	forgetChain,
	claimOf,
	author,
	current,
	id,
	live,
	mayChange,
	project,
	reinforce,
	session,
	sessionOf,
	SHOWN,
	text,
	tx
} from './brain-store';
import { continuity } from './brain-edit';
import { rankRecall } from './brain-recall';
import { linkOne } from './brain-upkeep';
import { defineOp } from './registry';
import { isAgent } from '../access';

export const brainOps = [
	defineOp({
		name: 'brain.capture',
		kind: 'mutation',
		description:
			"Remember something in the shared brain: writes one memory and its continuity note as one object (both or neither) and returns { memory, note }. text is the agent's own words, stored exactly; context says where it was learned; impact what it changed or taught. Kind and domain come from marker words unless given. importance: 0..1, low, high or auto (the default). standing marks how the person wants us to work: always briefed, never fades.",
		input: z.object({
			text: text(65_536),
			context: z.string().max(32_768).default(''),
			impact: z.string().max(16_384).default(''),
			importance: z.union([z.number().min(0).max(1), z.enum(['low', 'high', 'auto'])]).optional(),
			kind: z.enum(['episodic', 'semantic', 'procedural', 'prospective']).optional(),
			domain: z
				.enum(['foundational', 'identity', 'recurring', 'long-arc', 'topical', 'situational'])
				.optional(),
			tags: z.array(z.string().min(1).max(64)).max(32).default([]),
			standing: z.boolean().default(false),
			project: project.optional(),
			session
		}),
		run: async (ctx, i) => {
			await live(ctx);
			const guess = classify(i.text);
			const domain = i.domain ?? guess.domain;
			const { confidence, salience } = importance(
				i.importance === 'auto' ? undefined : i.importance,
				domain
			);
			const who = author(ctx);
			return tx(ctx, async (q) => {
				const [{ n }] = await q<{ n: number }>(
					`SELECT count(*)::int AS n FROM brain_memory WHERE state = 'active'`
				);
				const d = initialDynamics(n);
				const [m] = await q<{ id: string }>(
					`INSERT INTO brain_memory (content, content_at_encoding, context, impact, impact_source,
					 kind, domain, tags, confidence, salience, strength, stability, accessibility, standing,
					 project, session, agent, person)
					 VALUES ($1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
					 RETURNING id`,
					[
						i.text,
						i.context,
						i.impact,
						i.impact ? (ctx.user.agent ? 'agent' : 'person') : '',
						i.kind ?? guess.kind,
						domain,
						JSON.stringify(i.tags),
						confidence,
						salience,
						d.strength,
						d.stability,
						d.accessibility,
						i.standing,
						i.project ?? null,
						sessionOf(ctx, i.session),
						who.agent,
						who.person
					]
				);
				const [note] = await q<{ id: string }>(
					`INSERT INTO brain_note (memory_id, content, agent, person) VALUES ($1, $2, $3, $4)
					 RETURNING id`,
					[m.id, i.text, who.agent, who.person]
				);
				// I-112: links form at capture too, on shared words (spec 3.4, without a model).
				await linkOne(
					q,
					{ id: m.id, content: i.text, tags: i.tags },
					{ min: UPKEEP.captureOverlap, formedBy: 'encoding' }
				);
				return { memory: m.id, note: note.id };
			});
		}
	}),
	defineOp({
		name: 'brain.get',
		kind: 'query',
		description:
			'One memory, whole, by its memory or note id, with its links (link_list: the other memory, its first 120 characters, relation, weight, direction, and its lesson, state, strength, stability, accessibility and access_count), the active beliefs resting on it, its earlier versions, newest first, and hours: the sessions that recalled it, newest first. A corrected id names the current version; a forgotten one is not_found. An agent reading it recalls it: once per session it is reinforced and woken. A person reading it (the Brain view) changes nothing (I-108).',
		input: z.object({ id, session }),
		run: async (ctx, i) => {
			// I-108: only an agent's read is a recall; a person looking changes nothing.
			if (isAgent(ctx.user)) await live(ctx);
			return tx(ctx, async (q) => {
				const m = await current(q, i.id);
				// Only an agent's read is a recall (I-108); what was let go stays let go (I-110).
				if (isAgent(ctx.user) && m.archive_reason !== 'let_go')
					await reinforce(q, claimOf(ctx, i.session), [m.id]);
				const [row] = await q(
					`SELECT ${SHOWN}, m.content_at_encoding, m.strength, m.stability, m.accessibility,
					 m.lesson, n.id AS note FROM brain_memory m
					 LEFT JOIN brain_note n ON n.memory_id = m.id WHERE m.id = $1`,
					[m.id]
				);
				const link_list = await q(
					`SELECT CASE WHEN l.source_id = $1 THEN l.target_id ELSE l.source_id END AS id,
					 left(o.content, 120) AS words, l.relation, l.strength AS weight,
					 CASE WHEN l.source_id = $1 THEN 'out' ELSE 'in' END AS direction, l.formed_at,
					 o.lesson, o.state, o.strength, o.stability, o.accessibility, o.access_count
					 FROM brain_link l JOIN brain_memory o
					   ON o.id = CASE WHEN l.source_id = $1 THEN l.target_id ELSE l.source_id END
					 WHERE (l.source_id = $1 OR l.target_id = $1) AND o.archive_reason IS DISTINCT FROM 'forgotten'
					 ORDER BY l.strength DESC`,
					[m.id]
				);
				const beliefs = await q(
					`SELECT id, content AS statement, confidence FROM brain_belief
					 WHERE rests_on = $1 AND status = 'active' ORDER BY confidence DESC`,
					[m.id]
				);
				const versions = await q(
					`SELECT changed_at AS at, content AS words, impact, agent AS author_agent
					 FROM brain_version WHERE memory_id = $1 ORDER BY num DESC`,
					[m.id]
				);
				// I-145: the sessions in which an agent recalled it, for the view's In its hours.
				const hours = await q(
					`SELECT session, at FROM brain_reinforcement WHERE memory_id = $1 ORDER BY at DESC LIMIT 24`,
					[m.id]
				);
				return { ...row, link_list, beliefs, versions, hours };
			});
		}
	}),
	defineOp({
		name: 'brain.recall',
		kind: 'query',
		description:
			'Find memories in the shared brain by their words (memory and impact) and their meaning, fused by rank, with memories linked to them. Returns { items } with activation, words_rank, meaning_rank and similarity, best first, at most limit (default 16, max 50). Every memory returned is reinforced once per session and wakes if it was dormant; those returned together are linked co_activated. Archived memories never come back by words. Beside them, handoffs and journal entries that share the words of the query come back as { handoffs, journal }, read only.',
		input: z.object({
			query: z.string().min(1).max(4096),
			limit: z.number().int().min(1).max(50).default(16),
			session
		}),
		run: async (ctx, i) => {
			await live(ctx);
			return tx(ctx, async (q) => {
				const ranked = await rankRecall(ctx.ports.embedder, q, i.query, i.limit);
				const rows = await q<{ id: string }>(
					`SELECT ${SHOWN} FROM brain_memory m WHERE m.id = ANY($1::uuid[])`,
					[ranked.map((r) => r.id)]
				);
				const byId = new Map(rows.map((r) => [r.id, r]));
				const items = ranked.map((r) => ({ ...byId.get(r.id), ...r }));
				await reinforce(
					q,
					claimOf(ctx, i.session),
					items.map((m) => m.id)
				);
				// I-112: handoffs and journal entries are found by their words too, read only.
				return { items, ...(await continuity(q, i.query, i.limit)) };
			});
		}
	}),
	defineOp({
		name: 'brain.correct',
		kind: 'mutation',
		description:
			'Replace a memory with corrected words: either id of the pair corrects both. The new pair supersedes the old (kept, archived as corrected, unreachable by words); the old words are kept as a version. Impact carries over unless a new one is given. Returns { memory, note }.',
		input: z.object({ id, text: text(65_536), impact: z.string().max(16_384).optional() }),
		run: async (ctx, i) => {
			await live(ctx);
			const who = author(ctx);
			return tx(ctx, async (q) => {
				const old = await current(q, i.id);
				mayChange(ctx, old);
				const impact = i.impact ?? old.impact;
				const guess = classify(i.text);
				const [m] = await q<{ id: string }>(
					`INSERT INTO brain_memory (content, content_at_encoding, context, impact, impact_source,
					 kind, domain, tags, confidence, salience, strength, stability, accessibility, standing,
					 supersedes, project, session, agent, person)
					 SELECT $2, $2, context, $3, CASE WHEN $4 THEN $5 ELSE impact_source END, $6, domain,
					   CASE WHEN tags ? 'correction' THEN tags ELSE tags || '["correction"]'::jsonb END, 0.92, greatest(salience, 0.75), strength, stability,
					   greatest(accessibility, 0.5), standing, id, project, session, $7, $8
					 FROM brain_memory WHERE id = $1 RETURNING id`,
					[
						old.id,
						i.text,
						impact,
						i.impact !== undefined,
						ctx.user.agent ? 'agent' : 'person',
						guess.kind,
						who.agent,
						who.person
					]
				);
				await q(
					`UPDATE brain_memory SET state = 'archived', archive_reason = 'corrected',
					 archived_at = now(), superseded_by = $2 WHERE id = $1`,
					[old.id, m.id]
				);
				const [note] = await q<{ id: string }>(
					`INSERT INTO brain_note (memory_id, content, agent, person) VALUES ($1, $2, $3, $4)
					 RETURNING id`,
					[m.id, i.text, who.agent, who.person]
				);
				await q(
					`UPDATE brain_note SET status = 'superseded', superseded_by = $2 WHERE memory_id = $1`,
					[old.id, note.id]
				);
				await q(
					`INSERT INTO brain_link (source_id, target_id, relation, strength, formed_by)
					 VALUES ($1, $2, 'supersedes', 1, 'correction')`,
					[m.id, old.id]
				);
				if (old.content !== i.text || old.impact !== impact)
					await q(
						`INSERT INTO brain_version (memory_id, num, content, impact, reason, agent, person)
						 VALUES ($1, 1, $2, $3, 'correction', $4, $5)`,
						[m.id, old.content, old.impact, who.agent, who.person]
					);
				return { memory: m.id, note: note.id };
			});
		}
	}),
	defineOp({
		name: 'brain.forget',
		kind: 'mutation',
		description:
			'Forget a memory for good, by either id of its pair: it and every earlier version are archived as forgotten and never come back, by id or by words. Nothing is hard-deleted. An unknown id forgets nothing (not_found).',
		input: z.object({ id }),
		run: async (ctx, i) => {
			await live(ctx);
			return tx(ctx, async (q) => {
				const m = await current(q, i.id);
				mayChange(ctx, m);
				const ids = await forgetChain(q, m.id, { lessons: true });
				return { forgotten: ids.length };
			});
		}
	})
];
