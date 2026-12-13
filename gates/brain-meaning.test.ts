// G (I-98) Recall by words and meaning, on the store. A memory that shares no word with the query
// is found by meaning; with no embedder, or a failing one, recall still works by words; archived
// memories never come back by meaning (the scope filter runs before top-k); a memory linked to a
// hit lights up but never above the best seed; vectors of words that changed are replaced; with
// meaning running and 100+ memories, a word most of them hold is cut. Spec brain-engine.md
// sections 5, 6 and 15 ("Ranking"). The embedder here is a fixed toy: words of one concept
// share a direction, so the gate needs no network.
import { expect, test } from 'bun:test';
import type { Embedder } from '../api/brain/embed';
import { ada, useBrain } from '../test/helpers/brain';

const { provide, run, sql } = useBrain('meaning');

const CONCEPTS: Record<string, number> = {
	kiln: 0,
	oven: 0,
	furnace: 0,
	firing: 0,
	glaze: 1,
	coating: 1,
	enamel: 1,
	clay: 2,
	porcelain: 2,
	stoneware: 2,
	sell: 3,
	market: 3,
	customers: 3,
	price: 3
};
const toy: Embedder = {
	model: 'toy-1',
	embed: async (texts) =>
		texts.map((t) => {
			const v = Array<number>(8).fill(0);
			v[7] = 0.05;
			for (const w of t.toLowerCase().match(/[a-z]+/g) ?? [])
				if (w in CONCEPTS) v[CONCEPTS[w]] += 1;
			return v;
		})
};
const recall = (query: string, limit = 16) =>
	run('brain.recall', { query, limit, session: crypto.randomUUID() });

test('meaning finds what words miss; the reply says how each was found', async () => {
	provide('embedder', toy);
	const m = (await run('brain.capture', { text: 'The furnace needs twelve hours to cool' })).memory;
	const r = await recall('when can I open the kiln oven');
	const hit = r.items.find((i: { id: string }) => i.id === m);
	expect(hit).toBeDefined();
	expect(hit.words_rank).toBeNull();
	expect(hit.meaning_rank).toBe(1);
	expect(hit.similarity).toBeGreaterThan(0.35);
	const [p] = await sql(`SELECT model, dims FROM brain_passage WHERE item_id = $1 AND part = 0`, [
		m
	]);
	expect(p).toEqual({ model: 'toy-1', dims: 8 });
});

test('without an embedder, or with a failing one, recall works by words', async () => {
	const m = (await run('brain.capture', { text: 'Porcelain warps when fired too fast' })).memory;
	provide('embedder', null);
	expect((await recall('porcelain warps')).items[0].id).toBe(m);
	provide('embedder', { model: 'down', embed: () => Promise.reject(new Error('down')) });
	const r = await recall('porcelain warps');
	expect(r.items[0]).toMatchObject({ id: m, meaning_rank: null });
	provide('embedder', toy);
});

test('archived memories never come back by meaning', async () => {
	provide('embedder', toy);
	const gone = (await run('brain.capture', { text: 'Enamel coating recipe with lead' })).memory;
	await recall('enamel');
	await run('brain.forget', { id: gone });
	const r = await recall('glaze coating enamel');
	expect(r.items.map((i: { id: string }) => i.id)).not.toContain(gone);
});

test('a linked memory lights up, but never above the best seed', async () => {
	provide('embedder', toy);
	const a = (await run('brain.capture', { text: 'Customers pay more for celadon' })).memory;
	const b = (await run('brain.capture', { text: 'Wednesday is delivery day for the shop' })).memory;
	await sql(
		`INSERT INTO brain_link (source_id, target_id, relation, strength, formed_by)
		 VALUES ($1, $2, 'supports', 1, 'test')`,
		[a, b]
	);
	const r = await recall('market price celadon');
	const ids = r.items.map((i: { id: string }) => i.id);
	expect(ids[0]).toBe(a);
	const lit = r.items.find((i: { id: string }) => i.id === b);
	expect(lit).toMatchObject({ seed: false, words_rank: null, meaning_rank: null });
	expect(lit.activation).toBeLessThanOrEqual(r.items[0].activation);
});

test('vectors of words a memory no longer has are replaced', async () => {
	provide('embedder', toy);
	const m = (await run('brain.capture', { text: 'Stoneware likes a slow firing' })).memory;
	await recall('stoneware');
	const before = await sql(`SELECT part, text_hash FROM brain_passage WHERE item_id = $1`, [m]);
	await sql(
		`UPDATE brain_memory SET impact = 'Cool it slowly too.', impact_source = 'agent' WHERE id = $1`,
		[m]
	);
	await recall('stoneware');
	const after = await sql(`SELECT part, text_hash FROM brain_passage WHERE item_id = $1`, [m]);
	expect(after.length).toBe(before.length + 1);
	expect(after.some((p: { part: number }) => p.part === 1000)).toBe(true);
});

test('with meaning and 100+ memories, a word most of them hold is cut', async () => {
	provide('embedder', null);
	// Writes are limited to 60 a minute per account (I-99): the batch comes from three accounts.
	for (let i = 0; i < 110; i++)
		await run(
			'brain.capture',
			{ text: `Batch ${i} of studio notes` },
			{
				...ada,
				id: `u-batch-${i % 3}`
			}
		);
	const target = (await run('brain.capture', { text: 'Studio glaze shelf is full' })).memory;
	const plain = await recall('studio', 50);
	expect(plain.items.length).toBeGreaterThan(10);
	provide('embedder', toy);
	for (let i = 0; i < 20; i++) await recall('warm up the index');
	const cut = await recall('studio glaze');
	expect(cut.items[0].id).toBe(target);
	expect(
		cut.items.every(
			(i: { words_rank: number | null; id: string }) => i.id === target || i.words_rank === null
		)
	).toBe(true);
});
