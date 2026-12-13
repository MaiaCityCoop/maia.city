// G (I-98) Recall ranks by words and meaning. Spec brain-engine.md sections 5 and 6 and the
// "Ranking" gates of section 15: rank fusion with words 0.3 and meaning 0.5 at k = 60; meaning
// held to a floor on the best passage (0.325, calibrated on the recall set for Qwen3 Embedding
// 8B), the length penalty reorders but never drops; two hops of spreading activation, both
// directions, strongest five, summed before the floor; dormant memories receive but never
// relay; a lit memory never outranks the best seed; passage windows; a slow or failing embedder
// never holds anything.
import { expect, test } from 'bun:test';
import { embedAll, type Embedder } from '../api/brain/embed';
import { passages, PASSAGE, sentences } from '../api/brain/passages';
import {
	fuse,
	MEANING,
	meaningOrder,
	order,
	spread,
	type Link,
	type Node
} from '../api/brain/rank';

test('fusion: words 0.3 and meaning 0.5 over k + rank, each list counted once per id', () => {
	const s = fuse([
		{ ids: ['a', 'b', 'a'], weight: 0.3 },
		{ ids: ['b', 'c'], weight: 0.5 }
	]);
	expect(s.get('a')).toBeCloseTo(0.3 / 61, 12);
	expect(s.get('b')).toBeCloseTo(0.3 / 62 + 0.5 / 61, 12);
	expect(s.get('c')).toBeCloseTo(0.5 / 62, 12);
	expect([...s].sort((x, y) => y[1] - x[1])[0][0]).toBe('b');
});

test('meaning: floor on the best cosine, the penalty reorders and never drops', () => {
	expect(MEANING.floor).toBe(0.325);
	const items = [
		{ id: 'long', best: 0.6, vectors: 100 },
		{ id: 'short', best: 0.58, vectors: 1 },
		{ id: 'edge', best: MEANING.floor, vectors: 160 },
		{ id: 'under', best: MEANING.floor - 0.001, vectors: 1 }
	];
	const ids = meaningOrder(items).map((s) => s.id);
	expect(ids).toEqual(['short', 'long', 'edge']);
	expect(meaningOrder(items, { top: 1 }).map((s) => s.id)).toEqual(['short']);
});

const nodes = (active: string[], dormant: string[] = []) =>
	new Map<string, Node>([
		...active.map((id): [string, Node] => [id, { id, state: 'active' }]),
		...dormant.map((id): [string, Node] => [id, { id, state: 'dormant' }])
	]);
const link = (source: string, target: string, strength = 1, relation = 'supports'): Link => ({
	source,
	target,
	relation,
	strength
});

test('spreading: two hops, halving, both directions, dormant receive but never relay', () => {
	const ns = nodes(['s', 'a', 'b', 'c'], ['d', 'e']);
	const lit = spread(new Map([['s', 1]]), [link('a', 's'), link('a', 'b'), link('b', 'c')], ns);
	expect(lit.get('a')).toBeCloseTo(0.5, 12);
	expect(lit.get('b')).toBeCloseTo(0.5 * 0.25, 12);
	expect(lit.has('c')).toBe(false);
	const quiet = spread(new Map([['s', 1]]), [link('s', 'd'), link('d', 'e')], ns);
	expect(quiet.get('d')).toBeCloseTo(0.5, 12);
	expect(quiet.has('e')).toBe(false);
	expect(spread(new Map([['d', 1]]), [link('d', 'e')], ns).size).toBe(0);
});

test('spreading: strongest five, shares by strength times relation weight, summed before floor', () => {
	const many = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'];
	const ns = nodes(['s', 't', ...many, 'x']);
	const links = many.map((n, i) => link('s', n, 1 - i * 0.1));
	const lit = spread(new Map([['s', 1]]), links, ns, { hops: 1 });
	expect(lit.has('n6')).toBe(false);
	const total = [1, 0.9, 0.8, 0.7, 0.6].reduce((a, b) => a + b, 0);
	expect(lit.get('n1')).toBeCloseTo((0.5 * 1) / total, 12);
	const weak = [link('s', 'x', 0.5, 'co_activated'), link('s', 'n1', 1, 'supports')];
	const w = spread(new Map([['s', 1]]), weak, ns, { hops: 1 });
	expect(w.get('x')).toBeCloseTo((0.5 * 0.3) / 1.3, 12);
	const two = spread(
		new Map([
			['s', 0.24],
			['t', 0.24]
		]),
		[link('s', 'x', 1), link('t', 'x', 1), link('s', 'n1', 3), link('t', 'n2', 3)],
		ns,
		{ hops: 1 }
	);
	expect(two.get('x')).toBeCloseTo(2 * 0.24 * 0.5 * 0.25, 12);
});

test('order: activation is score over the best score; lit never outranks the best seed', () => {
	const fused = new Map([
		['a', 0.01],
		['b', 0.005],
		['c', 0.0009]
	]);
	const r = order(fused, new Map([['z', 1]]));
	expect(r.map((x) => x.id)).toEqual(['a', 'z', 'b']);
	expect(r[0]).toEqual({ id: 'a', activation: 1, seed: true });
	expect(r[2].activation).toBeCloseTo(0.5, 12);
});

test('passages: whole text, sentence windows overlapping by one sentence, lesson apart', () => {
	const s1 = 'Porcelain shrinks about fourteen percent in the kiln.';
	const s2 = 'Stoneware shrinks less, e.g. twelve percent.';
	const s3 = 'Measure before throwing.';
	expect(sentences(`${s1} ${s2} ${s3}`)).toEqual([s1, s2, s3]);
	const ps = passages(`${s1} ${s2} ${s3}`, 'Weigh the clay first.');
	expect(ps[0].text).toBe(`${s1} ${s2} ${s3}`);
	expect(ps.at(-1)).toMatchObject({ part: PASSAGE.lesson, text: 'Weigh the clay first.' });
	const long = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} says ${'x'.repeat(80)}.`);
	const lp = passages(long.join(' ')).filter((p) => p.part !== PASSAGE.lesson);
	expect(lp[0].text.length).toBeLessThanOrEqual(PASSAGE.whole);
	for (const p of lp.slice(1)) expect(p.text.length).toBeLessThanOrEqual(PASSAGE.window);
	expect(lp[2].text.startsWith(lp[1].text.split(/(?<=\.) /).at(-1)!)).toBe(true);
	const huge = Array.from({ length: 400 }, (_, i) => `Short ${i}${'y'.repeat(200)}.`).join(' ');
	expect(passages(huge).length).toBe(PASSAGE.max);
	expect(passages('Same words.')[0].hash).toBe(passages('Same words.')[0].hash);
	expect(passages('Same words.')[0].hash).not.toBe(passages('Other words.')[0].hash);
});

test('a slow or failing embedder never holds or fails anything; unusable vectors are dropped', async () => {
	let e: Embedder | null = { model: 'slow', embed: () => new Promise(() => {}) };
	const t = Date.now();
	expect(await embedAll(e, ['a'], 50)).toBeNull();
	expect(Date.now() - t).toBeLessThan(1000);
	e = { model: 'broken', embed: async () => Promise.reject(new Error('down')) };
	expect(await embedAll(e, ['a'])).toBeNull();
	e = { model: 'm', embed: async (x) => x.map((_, i) => (i ? [0, 0] : [3, 4])) };
	expect(await embedAll(e, ['a', 'b'])).toEqual({ model: 'm', vectors: [[0.6, 0.8], null] });
	e = null;
	expect(await embedAll(e, ['a'])).toBeNull();
});
