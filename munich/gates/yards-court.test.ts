// Holds the furnishing of the inner courtyards to what a walker needs: from every gateway the
// middle can be reached, nothing stands in a wall or in another thing, the same yard always looks
// the same, and no yard costs more than the budget allows.
import { beforeAll, expect, test } from 'bun:test';
import type { Court } from '../engine/yards/court/court';
import { makerOf } from '../engine/yards/court';
import { CELL, cellAt } from '../engine/yards/court/region';
import { outOf, within } from '../engine/yards/court/site';
import { SKIN } from '../engine/yards/court/heap';
import { lowWindows, onWall, sunk } from '../engine/yards/court/onwall';
import { LEAF, lies } from '../engine/yards/court/skins';
import { backDoorAt } from '../engine/yards/life/doors';
import { holesOf } from '../engine/facades/rhythm';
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
const EVERY = 7;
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

test('nothing cuts a corner of a yard off', () => {
	const wrong = courts.flatMap((c) => {
		const [all, free] = [reached({ ...c, rects: [] }), reached(c)];
		const { x0, z0, wide } = c.region;
		const lost = new Set(
			[...all].filter((k) => {
				const [x, z] = [x0 + ((k % wide) + 0.5) * CELL, z0 + (Math.floor(k / wide) + 0.5) * CELL];
				return !free.has(k) && !c.rects.some((t) => within(t, x, z, BODY));
			})
		);
		const pockets: string[] = [];
		for (const first of lost) {
			const queue = [first];
			lost.delete(first);
			for (const k of queue)
				for (const next of [k + 1, k - 1, k + wide, k - wide])
					if (lost.delete(next)) queue.push(next);
			const area = queue.length * CELL * CELL;
			if (area > 8) pockets.push(`yard ${c.region.yard.id}: ${area} m2`);
		}
		return pockets;
	});
	expect(wrong).toEqual([]);
});

test('nothing stands before a back door', () => {
	const wrong = courts.flatMap(({ rects, region }) =>
		region.walls.flatMap((w) => {
			const u = backDoorAt(w.h, w.f, w.s, w.from, w.open);
			// Where the yard lies higher than the floor there is none.
			if (u === null || sunk({ height }, w, u) > 0.7) return [];
			const at = [0.6, 1.1].map(
				(d) => [0, 1].map((k) => onWall(w)(u, 0, d)[k * 2]!) as [number, number]
			);
			return rects.some((t) => at.some((p) => within(t, ...p, 0.2)))
				? [`yard ${region.yard.id} at ${at[0]!.map(Math.round)}`]
				: [];
		})
	);
	expect(wrong).toEqual([]);
});

test('one yard in five has a frame for carpets, away from trees and from the ways', () => {
	const trees = baked.buildings.arrays.yardTrees as Int32Array;
	const bars = courts.flatMap(({ rects, region }) =>
		rects.filter((t) => t.what === 'carpet').map((t) => ({ t, region }))
	);
	expect(bars.length).toBeGreaterThan(0);
	expect(bars.length / courts.length).toBeLessThan(0.3);
	const wrong = bars.filter(({ t, region }) => {
		if (region.path[cellAt(region, ...outOf(t, 0, 1))]) return true;
		for (let i = 0; i < trees.length; i += 2)
			if (Math.hypot(trees[i]! / 100 - t.x, trees[i + 1]! / 100 - t.z) < 1.5) return true;
		return false;
	});
	expect(wrong.map(({ region }) => region.yard.id)).toEqual([]);
});

test('the doors of a workshop hide a whole window or none', () => {
	let shops = 0;
	const cut: string[] = [];
	for (const { region, rects } of courts)
		for (const t of rects.filter((r) => r.what === 'workshop')) {
			shops++;
			for (const w of region.walls) {
				const at = onWall(w);
				for (const { u, y, hx, hy } of lowWindows(w)) {
					const [x, , z] = at(u, y, 0);
					const [aside, off] = [
						(x - t.x) * Math.cos(t.turn) - (z - t.z) * Math.sin(t.turn),
						(x - t.x) * Math.sin(t.turn) + (z - t.z) * Math.cos(t.turn)
					];
					if (Math.abs(off) > 1 || Math.abs(aside) > hx + 1.3) continue;
					const floor = height(t.x, t.z);
					const [low, top] = [at(u, y - hy, 0)[1] - floor, at(u, y + hy, 0)[1] - floor];
					if (low > t.tall) continue;
					if (Math.abs(aside) + hx > 1.32 || top > t.tall) cut.push(`${region.yard.id} ${w.h.i}`);
				}
			}
		}
	expect(shops).toBeGreaterThan(3);
	expect(cut).toEqual([]);
});

test('ivy and wine grow round the windows', () => {
	const climbs: readonly number[] = [LEAF.ivy, LEAF.wine, LEAF.ground, LEAF.wineGround];
	let [cards, over] = [0, 0];
	for (const { leaves, region } of courts) {
		const [p, kinds] = [leaves.at.position!.data, leaves.at.aLeaf!.data];
		const holes = region.walls.flatMap((w) => {
			const at = onWall(w);
			return [...holesOf(w.f.grid)]
				.filter(({ u }) => u > w.from && u < w.from + w.s.length)
				.map(({ u, y, hx, hy }) => ({ at: at(u, y, 0), hx, hy, w }));
		});
		for (let k = 0; k < p.length; k += 12) {
			if (!climbs.includes(kinds[k]!)) continue;
			cards++;
			const c = [0, 1, 2].map((i) => (p[k + i]! + p[k + 6 + i]!) / 2) as [number, number, number];
			over += +holes.some(({ at, hx, hy, w }) => {
				const [dx, dy, dz] = [c[0] - at[0], c[1] - at[1], c[2] - at[2]];
				const [u, out] = [dx * w.t[0] + dz * w.t[1], dx * w.n[0] + dz * w.n[1]];
				return Math.abs(u) < hx && Math.abs(dy) < hy && out > -0.1 && out < 0.6;
			});
		}
	}
	expect(cards).toBeGreaterThan(1000);
	expect(over).toBe(0);
});

test('snow lies on roofs and lids, and is carried off with the winter', () => {
	const snowy = (pile: Court['solid']) => {
		const { data } = pile.at.aSkin!;
		return data.some((v, i) => i % 4 === 0 && v === SKIN.snow[0]);
	};
	expect(courts.some((c) => snowy(c.solid) || snowy(c.warm.solid))).toBe(false);
	expect(courts.filter((c) => snowy(c.cold.solid)).length / courts.length).toBeGreaterThan(0.8);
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
			.map(
				(t) => `yard ${region.yard.id}: ${t.what ?? 'thing'} ${t.hx * 2} x ${t.hz * 2} x ${t.tall}`
			)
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
	for (const { floor, solid, leaves, warm, cold } of courts) {
		for (const pile of [floor, solid, leaves, warm.solid, warm.leaves, cold.solid])
			for (const { data } of Object.values(pile.at)) expect(data.every(Number.isFinite)).toBe(true);
		const faces = (...piles: Court['solid'][]) =>
			piles.reduce((sum, { index }) => sum + index.length / 3, 0);
		expect(faces(floor, solid, leaves, warm.solid, warm.leaves)).toBeLessThan(190_000);
		expect(faces(floor, solid, leaves, cold.solid)).toBeLessThan(200_000);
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
