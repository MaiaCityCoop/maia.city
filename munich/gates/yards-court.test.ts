// Holds the furnishing of the inner courtyards to what a walker needs: from every gateway the
// middle can be reached, nothing stands in a wall or in another thing, the same yard always looks
// the same, and no yard costs more than the budget allows.
import { beforeAll, expect, test } from 'bun:test';
import type { Court } from '../engine/yards/court/court';
import { makerOf } from '../engine/yards/court';
import { CELL, cellAt } from '../engine/yards/court/region';
import { outOf, within } from '../engine/yards/court/site';
import { lies } from '../engine/yards/court/skins';
import { sees } from '../engine/yards/court/sight';
import { yardTrees } from '../engine/yards/court/trees';
import { SPECIES } from '../engine/plants/species';
import type { Baked } from '../engine/parts';
import { Walls } from '../city/outlines';
import { openPassages } from '../engine/landmarks/passages';
import { placeIn } from '../engine/yards/plan';
import { asset, ground, outlines } from './read';

/** Half a walker's width. */
const BODY = 0.3;
/** Every so many yards one is furnished here; all of them take minutes. */
const EVERY = 11;
const names = ['buildings', 'ground', 'props'] as const;
const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
const height = ground();
let maker: ReturnType<typeof makerOf>;
let courts: Court[];

beforeAll(() => {
	maker = makerOf(baked, height);
	courts = maker.yards.filter((_, i) => i % EVERY === 0).map(maker.make);
}, 240_000);

/** Squares a walker reaches from the middle without touching a thing. */
function reached({ region, rects }: Court): Set<number> {
	const { far, wide, heart } = region;
	const blocked = (k: number) => {
		const x = region.x0 + ((k % wide) + 0.5) * CELL;
		const z = region.z0 + (Math.floor(k / wide) + 0.5) * CELL;
		return rects.some((t) => within(t, x, z, BODY));
	};
	const start = cellAt(region, ...heart);
	const seen = new Set([start]);
	const queue = [start];
	for (const k of queue)
		for (const by of [1, -1, wide, -wide]) {
			const next = k + by;
			if (seen.has(next) || !(far[next]! >= 0.5) || blocked(next)) continue;
			seen.add(next);
			queue.push(next);
		}
	return seen;
}

/** An eye of a standing person. */
const eye = ([x, z]: readonly [number, number]) => ({ x, y: height(x, z) + 1.7, z });

test('a yard is drawn for whoever stands in it or looks through its gateway, seldom for others', () => {
	const { list } = outlines();
	openPassages(list);
	const walls = new Walls(list);
	const missing: string[] = [];
	let [asked, drawn] = [0, 0];
	for (const { region } of courts) {
		const { yard, mouths } = region;
		if (!sees(region, eye(yard.at), 1.7, walls)) missing.push(`yard ${yard.id} from its middle`);
		for (const { way, inside } of mouths) {
			const out = (t: number) => (inside ? t : way.length - t);
			for (const t of [-12, -5, -1, way.length / 2])
				if (!sees(region, eye(placeIn(way, out(t), 0)), 1.7, walls))
					missing.push(`yard ${yard.id} through way ${way.id} from ${t}`);
			for (const s of [-14, 14]) {
				const at = placeIn(way, out(-4), s);
				if (walls.blocks(...at)) continue;
				asked++;
				drawn += +sees(region, eye(at), 1.7, walls);
			}
		}
	}
	console.log(`yards: ${drawn} of ${asked} are drawn for somebody 14 m beside the gateway`);
	expect(missing).toEqual([]);
	expect(drawn / asked).toBeLessThan(0.5);
}, 60_000);

test('from every gateway one walks to the middle', () => {
	const shut = courts.flatMap((c) => {
		const free = reached(c);
		return c.region.mouths
			.filter(({ at, way, inside }) => {
				const on = inside ? 1 : -1;
				return ![0.8, 1.2, 1.6, 2.2, 2.8].some((d) =>
					free.has(cellAt(c.region, at[0] + way.dir[0] * d * on, at[1] + way.dir[1] * d * on))
				);
			})
			.map(({ way }) => `yard ${c.region.yard.id}, way ${way.id}`);
	});
	expect(shut).toEqual([]);
});

test('nothing stands in another thing', () => {
	const wrong = courts.flatMap(({ rects, region }) =>
		rects.flatMap((a, i) =>
			rects.some((b, j) => j !== i && within(b, a.x, a.z)) ? [`yard ${region.yard.id}`] : []
		)
	);
	expect(wrong).toEqual([]);
});

test('nothing stands before a gateway', () => {
	const wrong = courts.flatMap(({ rects, region }) =>
		region.mouths.flatMap(({ at, way, inside }) => {
			const on = inside ? 1 : -1;
			const spot = [at[0] + way.dir[0] * on, at[1] + way.dir[1] * on] as const;
			return rects.some((t) => within(t, ...spot, BODY)) ? [`way ${way.id}`] : [];
		})
	);
	expect(wrong).toEqual([]);
});

test('things stand in the open, not in a house', () => {
	const wrong = courts.flatMap(({ rects, region }) =>
		rects
			.filter((t) => {
				// A shed of the map stands where the map has it.
				if (region.shut[cellAt(region, t.x, t.z)]) return false;
				const [x, z] = outOf(t, 0, t.hz * 0.6);
				return !(region.far[cellAt(region, x, z)]! > 0);
			})
			.map(() => `yard ${region.yard.id}`)
	);
	expect(wrong).toEqual([]);
});

test('a yard looks the same on every visit', () => {
	for (const c of courts.slice(0, 6)) {
		const again = maker.make(c.region.yard);
		expect(again.rects).toEqual(c.rects);
		expect(again.solid.index.length).toBe(c.solid.index.length);
		expect(again.leaves.at.position!.data).toEqual(c.leaves.at.position!.data);
	}
}, 60_000);

test('all numbers are numbers, and none costs more than the budget', () => {
	for (const { floor, solid, leaves } of courts) {
		for (const pile of [floor, solid, leaves])
			for (const { data } of Object.values(pile.at)) expect(data.every(Number.isFinite)).toBe(true);
		expect((floor.index.length + solid.index.length + leaves.index.length) / 3).toBeLessThan(
			190_000
		);
	}
});

test('every sort of yard is there, cafés in the old town only', () => {
	const sorts = new Set(courts.map((c) => c.mix.sort));
	expect([...sorts].sort()).toEqual(['cafe', 'green', 'lane', 'office', 'work']);
	for (const { mix, region } of courts)
		if (mix.sort === 'cafe') expect(Math.hypot(...region.yard.at)).toBeLessThan(760);
});

test('in winter only a few tables are out, where tables were', () => {
	const cafes = courts.filter((c) => c.mix.sort === 'cafe');
	expect(cafes.length).toBeGreaterThan(0);
	for (const { cold, rects } of cafes) {
		expect(cold.rects.length).toBeLessThanOrEqual(4);
		for (const t of cold.rects) expect(rects).toContainEqual({ ...t, warm: true });
		expect(cold.seats.length).toBeLessThanOrEqual(8);
	}
});

test('a tree of the yards has room for its crown and stands in nothing', () => {
	const planted = yardTrees(
		baked.buildings.arrays,
		height,
		SPECIES.map((_, i) => i * 10)
	);
	expect(planted.length).toBeGreaterThan(5000);
	expect(planted.every((t) => t.wide >= 1.2 && t.wide <= 11 && t.tall <= 17)).toBe(true);
	const stems = courts.map(({ rects, region: { yard } }) => ({
		rects: rects.filter((t) => !t.warm),
		near: planted.filter((t) => Math.hypot(t.x - yard.at[0], t.z - yard.at[1]) < 40)
	}));
	const wrong = stems.flatMap(({ rects, near }) =>
		near.filter((t) => rects.some((r) => r.tall < 2 && within(r, t.x, t.z)))
	);
	expect(wrong.length).toBeLessThan(3);
});

test('snow lies deeper than in the street, and never without a snowfall', () => {
	expect(lies(0)).toBe(0);
	for (const snow of [0.05, 0.2, 0.5, 0.9]) expect(lies(snow)).toBeGreaterThan(snow);
	expect(lies(1)).toBeLessThanOrEqual(1);
});
