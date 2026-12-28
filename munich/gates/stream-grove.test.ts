// A phone knows every tree of the city by twelve bytes. Held here against the city that plants all of
// them from the map: tree by tree the same, with every place that plants itself and without.
import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { Vector3 } from 'three';
import { gzipSync } from 'node:zlib';
import { readGreen, CLEARS } from '../bake/tiles/green/map';
import { treesFile } from '../bake/tiles/green/trees';
import { pack } from '../city/pack';
import type { Season } from '../film/types';
import { growAll, standing } from '../engine/plants';
import { WORDS } from '../engine/plants/living';
import { attributesOf, Stand, type Standing } from '../engine/plants/stand';
import { Cards } from '../engine/stream/green/cards';
import { Grove } from '../engine/stream/green/grove';
import { readTrees, type TreesFile } from '../engine/stream/green/trees';
import { yardTrees } from '../engine/yards/court/trees';
import { asset } from './read';

setDefaultTimeout(240_000);
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const green = readGreen();
const { models, first } = growAll();
const whole = standing(green.baked.props.arrays, green.height, first).concat(
	yardTrees(green.baked.buildings.arrays, green.height, first)
);
const file = asset<TreesFile['meta']>('green/trees') as TreesFile;
const grove = new Grove(readTrees(file), models, first);
const spot = ({ x, z }: { x: number; z: number }) =>
	`${Math.round(x * 100)},${Math.round(z * 100)}`;
const shown = () =>
	Array.from({ length: grove.count }, (_, i) => i).filter((i) => grove.stands(grove.whose[i]!));
const places = (there: boolean) => {
	for (const name of Object.keys(CLEARS)) grove.replace(name, there);
};

describe('every tree of the city in twelve bytes', () => {
	test('the file is the one the bake makes of the map', () => {
		const again = treesFile(green);
		expect(file.meta).toEqual(again.meta);
		for (const [name, list] of Object.entries(again.arrays))
			expect(Bun.hash(file.arrays[name]!)).toBe(Bun.hash(list));
	});

	test('with all places there it is the whole city, tree by tree', () => {
		places(true);
		const by = Map.groupBy(whole, spot);
		const wrong: unknown[] = [];
		for (const i of shown()) {
			const tree = grove.tree(i);
			const same = by.get(spot(tree)) ?? [];
			const k = same.findIndex((t) => twins(t, tree));
			if (k < 0) wrong.push([tree, same]);
			else same.splice(k, 1);
		}
		expect(wrong.slice(0, 3)).toEqual([]);
		expect([...by.values()].flat().slice(0, 3)).toEqual([]);
	});

	test('without them stands what the map has in their place, and nothing they bring', () => {
		places(true);
		const all = new Set(shown().map((i) => spot(grove.tree(i))));
		const mapped = standing(green.raw, green.height, first);
		for (const [name, clear] of Object.entries(CLEARS)) {
			const stays = new Set(standing(clear(green.raw), () => 0, first).map(spot));
			const taken = mapped.filter((t) => !stays.has(spot(t)));
			expect(taken.length).toBeGreaterThan(0);
			grove.replace(name, false);
			const now = new Set(shown().map((i) => spot(grove.tree(i))));
			for (const t of taken) expect(now.has(spot(t))).toBeTrue();
			const known = new Set(mapped.map(spot));
			const brought = [...stays].filter((s) => !known.has(s));
			for (const s of brought) expect([all.has(s), now.has(s)]).toEqual([true, false]);
			expect(now.size).toBe(all.size + taken.length - brought.length);
			grove.replace(name, true);
		}
	});

	test('a living tree is grown, turned and coloured as in the whole city, in every season', () => {
		places(true);
		const stand = new Stand(whole, models, models.map(attributesOf), false);
		const at = new Map(whole.map((t, i) => [spot(t), i]));
		const [mine, theirs] = [new Float32Array(WORDS), new Float32Array(WORDS)];
		for (const season of SEASONS) {
			stand.season(season);
			grove.season(season);
			for (const i of shown().filter((_, k) => k % 13 === 0)) {
				grove.write(i, mine, 0);
				stand.write(at.get(spot(grove.tree(i)))!, theirs, 0);
				mine.forEach((v, k) => expect(Math.abs(v - theirs[k]!)).toBeLessThan(0.0065));
			}
		}
	});

	test('whoever asks around a place gets all that is near', () => {
		places(false);
		const [out, foot] = [new Uint32Array(12_000), new Vector3()];
		const all = shown().map((i) => ({ i, ...grove.tree(i) }));
		for (const [x, z, reach] of [
			[0, 40, 150],
			[1149, -1388, 150],
			[-1950, 300, 600],
			[-2800, -2500, 90]
		] as const) {
			const found = new Set(out.slice(0, grove.around(x, z, reach, out)));
			const near = all.filter((t) => Math.hypot(t.x - x, t.z - z) < reach);
			for (const t of near) expect(found.has(t.i)).toBeTrue();
			for (const i of found) {
				grove.foot(i, foot);
				expect(Math.hypot(foot.x - x, foot.z - z)).toBeLessThan((reach + 52) * Math.SQRT2);
			}
		}
	});
});

test('all of it weighs next to nothing: file, page and card', () => {
	const bytes = gzipSync(pack(file.arrays, file.meta), { level: 9 }).length;
	const cards = [...new Cards(grove).lay({ uOwn: { value: null as never } })];
	const card = cards.reduce(
		(n, { geometry: { attributes } }) =>
			n + attributes.iSpot!.array.byteLength + attributes.iTree!.array.byteLength,
		0
	);
	const each = (n: number) => n / grove.count;
	expect(grove.count).toBeGreaterThan(40_000);
	expect(each(bytes)).toBeLessThan(9);
	expect(each(grove.weight)).toBeLessThan(16);
	expect(each(card)).toBe(16);
	expect(card).toBeLessThan(1.2e6);
	// From high above each square is a draw of its own.
	expect(cards.length).toBeLessThan(45);
});

/** The same tree, but for half a centimetre. */
const twins = (a: Standing, b: Standing): boolean =>
	a.model === b.model &&
	Math.abs(a.turn - b.turn) < 1e-6 &&
	[a.y - b.y, a.tall - b.tall, a.wide - b.wide].every((d) => Math.abs(d) < 0.0051);
