// I-98 Brain 2: recall by words and by meaning (spec brain-engine.md sections 5 and 6). Words
// come from the `words` full-text column, meaning from passage vectors; the lists are fused by
// reciprocal rank, activation spreads two hops over links, then results are filtered and cut.
// Meaning is a rebuildable cache: with no embedder, or a failing one, recall ranks by words.
import { config, isPglite } from '../config';
import { attestedEmbeddings } from '../ai';
import { type Embedder, embedAll, sized } from '../brain';
import { searchWords } from '../brain';
import { passages, PASSAGE, SOURCE_HASH_SQL } from '../brain';
import { FUSION, fuse, meaningOrder, order, spread, type Link, type Node } from '../brain';
import type { Q } from './brain-store';
import { credential } from '../services';

/** Words held by more than this share of live memories are cut, once there are this many. */
export const COMMON = { share: 0.25, from: 100 } as const;
/** How deep each list is read before fusion. */
export const DEPTH = { words: 30, dormant: 10 } as const;
/**
 * How much indexing each pass does. A memory is embedded whole or not at all. Recall takes only
 * memories short enough for its 2 s budget; upkeep, with 20 s, takes the long ones too, so one
 * long memory never stalls the rest (I-111, B6).
 */
export const INDEX = {
	recall: { memories: 8, passages: 16, budgetMs: 2000 },
	upkeep: { memories: 64, passages: PASSAGE.max, budgetMs: 20_000 }
} as const;
export type IndexLimits = { memories: number; passages: number; budgetMs: number };

export function getEmbedder() {
	const { model, dims } = config.embed;
	// PGlite (dev, tests) never borrows avenMAIA's key: it embeds only with its own.
	const apiKey = credential('embed') || (isPglite() ? '' : credential('redpill'));
	return apiKey ? sized(model, dims, attestedEmbeddings(apiKey, model, dims)) : null;
}

const toVector = (v: number[]) => `[${v.join(',')}]`;

type Row = { id: string; content: string; impact: string; impact_source: string };

/**
 * Embeds one memory's passages that have no vector of its current words for the embedder's
 * model, within the time left, and drops vectors of words it no longer has. All of its missing
 * vectors are written or none: a memory is never half indexed. Returns whether it is complete.
 */
async function indexOne(e: Embedder, q: Q, m: Row, deadline: number): Promise<boolean> {
	const want = passages(m.content, m.impact_source ? m.impact : '');
	const have = await q<{ part: number; text_hash: string }>(
		'SELECT part, text_hash FROM brain_passage WHERE item_id = $1 AND model = $2',
		[m.id, e.model]
	);
	const keep = new Set(want.map((p) => `${p.part}:${p.hash}`));
	const known = new Set(have.map((h) => `${h.part}:${h.text_hash}`));
	const missing = want.filter((p) => !known.has(`${p.part}:${p.hash}`));
	const got = missing.length
		? await embedAll(
				e,
				missing.map((p) => p.text),
				deadline - Date.now()
			)
		: null;
	if (missing.length && (!got || got.vectors.some((v) => !v))) return false;
	// I-244: the stale parts go in one statement, the missing ones come in one.
	const stale = have.filter((h) => !keep.has(`${h.part}:${h.text_hash}`)).map((h) => h.part);
	if (stale.length)
		await q(
			'DELETE FROM brain_passage WHERE item_id = $1 AND model = $2 AND part = ANY($3::int[])',
			[m.id, e.model, stale]
		);
	if (missing.length) {
		const vectors = missing.map((_, k) => got!.vectors[k]!);
		await q(
			`INSERT INTO brain_passage (item_id, model, part, text_hash, dims, embedding)
			 SELECT $1, $2, u.part, u.hash, u.dims, u.v::vector
			 FROM unnest($3::int[], $4::text[], $5::int[], $6::text[]) AS u(part, hash, dims, v)
			 ON CONFLICT (item_id, model, part)
			 DO UPDATE SET text_hash = EXCLUDED.text_hash, dims = EXCLUDED.dims,
			   embedding = EXCLUDED.embedding, at = now()`,
			[
				m.id,
				e.model,
				missing.map((p) => p.part),
				missing.map((p) => p.hash),
				vectors.map((v) => v.length),
				vectors.map(toVector)
			]
		);
	}
	return true;
}

/**
 * Indexes memories whose vectors are missing or of old words, newest first, one at a time within
 * the budget: those that fit are written, the rest wait for the next pass. Never throws: a failure
 * leaves meaning to the next pass, and words work meanwhile. Returns how many were indexed.
 */
export async function indexPending(
	e: Embedder | null,
	q: Q,
	limits: Partial<IndexLimits> | number = INDEX.recall
): Promise<number> {
	const o: IndexLimits = {
		...INDEX.recall,
		...(typeof limits === 'number' ? { ...INDEX.upkeep, memories: limits } : limits)
	};
	if (!e) return 0;
	const deadline = Date.now() + o.budgetMs;
	await q('SAVEPOINT brain_index');
	try {
		const rows = await q<Row>(
			`SELECT m.id, m.content, m.impact, m.impact_source FROM brain_memory m
			 WHERE m.state <> 'archived' AND (
			   NOT EXISTS (SELECT 1 FROM brain_passage p WHERE p.item_id = m.id AND p.model = $1
			     AND p.part = 0 AND p.text_hash = ${SOURCE_HASH_SQL('m.content')})
			   OR (m.impact_source <> '' AND m.impact ~ '\\S' AND NOT EXISTS (
			     SELECT 1 FROM brain_passage p WHERE p.item_id = m.id AND p.model = $1
			     AND p.part = $3 AND p.text_hash = ${SOURCE_HASH_SQL('m.impact')})))
			 ORDER BY m.created_at DESC LIMIT $2`,
			[e.model, o.memories * 4, PASSAGE.lesson]
		);
		let n = 0;
		for (const m of rows) {
			if (n >= o.memories || Date.now() >= deadline) break;
			if (passages(m.content, m.impact_source ? m.impact : '').length > o.passages) continue;
			if (await indexOne(e, q, m, deadline)) n++;
		}
		await q('RELEASE SAVEPOINT brain_index');
		return n;
	} catch {
		await q('ROLLBACK TO SAVEPOINT brain_index');
		return 0;
	}
}

type Hit = { id: string; best: number; vectors: number };

/** Every live memory's best passage cosine to the query vector: scope first, then top-k. */
async function meaningList(q: Q, model: string, vector: number[]): Promise<Hit[]> {
	const rows = await q<Hit>(
		`SELECT p.item_id AS id, max(1 - (p.embedding <=> $2::vector)) AS best, count(*)::int AS vectors
		 FROM brain_passage p JOIN brain_memory m ON m.id = p.item_id
		 WHERE p.model = $1 AND m.state IN ('active', 'dormant')
		   AND p.text_hash = ${SOURCE_HASH_SQL(`CASE WHEN p.part = $3 THEN m.impact ELSE m.content END`)}
		 GROUP BY p.item_id`,
		[model, toVector(vector), PASSAGE.lesson]
	);
	return meaningOrder(rows.map((r) => ({ ...r, best: Number(r.best) })));
}

/**
 * The words list: active best first (30), then dormant (10). With meaning running and enough
 * memories, words held by more than a quarter of them are cut, except for memories meaning
 * cannot search (no vector of the model), which are still searched with every word.
 */
async function wordsList(q: Q, query: string, model: string | null): Promise<string[]> {
	const all = searchWords(query);
	if (!all.length) return [];
	const cut = model ? await uncommon(q, all) : all;
	const tsq = (ws: string[]) => ws.join(' | ');
	const rows = await q<{ id: string; rank: number; state: string }>(
		`SELECT m.id, m.state, ts_rank(m.words, to_tsquery('simple', CASE
		   WHEN $3::text IS NOT NULL AND NOT EXISTS (SELECT 1 FROM brain_passage p
		     WHERE p.item_id = m.id AND p.model = $3) THEN $1 ELSE $2 END)) AS rank
		 FROM brain_memory m
		 WHERE m.state IN ('active', 'dormant') AND (
		   ($2 <> '' AND m.words @@ to_tsquery('simple', $2)) OR
		   ($3::text IS NOT NULL AND m.words @@ to_tsquery('simple', $1) AND NOT EXISTS (
		     SELECT 1 FROM brain_passage p WHERE p.item_id = m.id AND p.model = $3)))
		 ORDER BY rank DESC, m.created_at DESC, m.id`,
		[tsq(all), tsq(cut), model]
	);
	const active = rows.filter((r) => r.state === 'active').slice(0, DEPTH.words);
	const dormant = rows.filter((r) => r.state === 'dormant').slice(0, DEPTH.dormant);
	return [...active, ...dormant].sort((a, b) => Number(b.rank) - Number(a.rank)).map((r) => r.id);
}

/** The words not held by more than a quarter of live memories (all of them below 100). */
export async function uncommon(q: Q, words: string[]): Promise<string[]> {
	const [{ n }] = await q<{ n: number }>(
		`SELECT count(*)::int AS n FROM brain_memory WHERE state IN ('active', 'dormant')`
	);
	if (n < COMMON.from) return words;
	const held = await q<{ w: string; df: number }>(
		`SELECT w, (SELECT count(*)::int FROM brain_memory m WHERE m.state IN ('active', 'dormant')
		   AND m.words @@ to_tsquery('simple', w)) AS df
		 FROM unnest($1::text[]) AS w`,
		[words]
	);
	return held.filter((h) => h.df <= n * COMMON.share).map((h) => h.w);
}

/** The links and states one hop out from a ring of memories. */
async function hop(q: Q, ring: string[]) {
	const ls = await q<{ source_id: string; target_id: string; relation: string; strength: number }>(
		`SELECT source_id, target_id, relation, strength FROM brain_link
		 WHERE source_id = ANY($1::uuid[]) OR target_id = ANY($1::uuid[])`,
		[ring]
	);
	const ns = await q<Node>(
		`SELECT id, state FROM brain_memory WHERE state IN ('active', 'dormant')
		 AND id = ANY($1::uuid[])`,
		[[...new Set([...ring, ...ls.flatMap((l) => [l.source_id, l.target_id])])]]
	);
	return { ls, ns };
}

/** The links and states around the seeds, two hops out (I-244: two set reads, never one per node). */
async function graph(q: Q, seeds: string[]) {
	const links: Link[] = [];
	const nodes = new Map<string, Node>();
	const add = ({ ls, ns }: Awaited<ReturnType<typeof hop>>, ring: string[]) => {
		for (const n of ns) nodes.set(n.id, n);
		for (const l of ls)
			links.push({
				source: l.source_id,
				target: l.target_id,
				relation: l.relation,
				strength: Number(l.strength)
			});
		return ns.map((n) => n.id).filter((id) => !ring.includes(id));
	};
	if (!seeds.length) return { links, nodes };
	const second = add(await hop(q, seeds), seeds);
	if (second.length) add(await hop(q, second), second);
	return { links, nodes };
}

export type RecallRank = {
	id: string;
	activation: number;
	seed: boolean;
	words_rank: number | null;
	meaning_rank: number | null;
	similarity: number | null;
};

/** Ranks live memories for a query: words and meaning fused, then spread over links, cut to limit. */
export async function rankRecall(
	e: Embedder | null,
	q: Q,
	query: string,
	limit: number
): Promise<RecallRank[]> {
	await indexPending(e, q);
	const asked = await embedAll(e, [query]);
	const vector = asked?.vectors[0] ?? null;
	const model = vector ? asked!.model : null;
	const words = await wordsList(q, query, model);
	const meaning = model && vector ? await meaningList(q, model, vector) : [];
	const fused = fuse([
		{ ids: words, weight: FUSION.words },
		{ ids: meaning.map((m) => m.id), weight: FUSION.meaning }
	]);
	if (!fused.size) return [];
	const { links, nodes } = await graph(q, [...fused.keys()]);
	const best = Math.max(...fused.values());
	const lit = spread(new Map([...fused].map(([id, s]) => [id, s / best])), links, nodes);
	const sim = new Map(meaning.map((m) => [m.id, m.best]));
	return order(fused, lit)
		.filter((r) => nodes.has(r.id))
		.slice(0, limit)
		.map((r) => ({
			...r,
			words_rank: words.includes(r.id) ? words.indexOf(r.id) + 1 : null,
			meaning_rank: sim.has(r.id) ? meaning.findIndex((m) => m.id === r.id) + 1 : null,
			similarity: sim.get(r.id) ?? null
		}));
}
