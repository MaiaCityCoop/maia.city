// Cuts the houses of the map into tiles (engine/stream/houses/data.ts reads them). No house is cut:
// it goes to the tile of its middle, and copies of the neighbours it shares a gateway with come
// along. What a house asks the land for is asked here, once, and written down.
import type { Box } from '../../city/geo';
import type { Arrays } from '../../city/pack';
import { tileAt, type TileId } from '../../city/tile';
import type { Baked, House } from '../../engine/facades/houses';
import { liftOf } from '../../engine/facades/foot';
import { frontsOf } from '../../engine/facades/layout';
import { Soup } from '../../engine/facades/soup';
import { BITS, type HouseMeta, ROLES, spotKey } from '../../engine/stream/houses/data';
import { wound } from '../../engine/stream/wire';
import { stopsOf } from './solid';
import { shell } from '../../engine/yards/gate/shell';
import { WORDS, type WayIn } from '../../engine/yards/plan';
import type { Town } from './town';

export type HouseFile = { arrays: Arrays; meta: HouseMeta };
type Rows = { first: { ring: number; point: number; run: number }; points: number; runs: number };

/** Where a house lies in the lists that all houses share. */
function rowsOf(c: Baked): Map<number, Rows> {
	const out = new Map<number, Rows>();
	let [point, run] = [0, 0];
	for (let at = 0; at < c.rings.length; ) {
		const many = c.rings[at + 1]!;
		let points = 0;
		for (let r = 0; r < many; r++) points += c.rings[at + 2 + r]!;
		let runs = 0;
		for (let p = point; p < point + points; p++) runs += c.runs[p]!;
		out.set(c.rings[at]!, { first: { ring: at, point, run }, points, runs });
		[point, run, at] = [point + points, run + runs, at + 2 + many];
	}
	return out;
}

const boxed = (h: House): Box => {
	const [xs, zs] = [h.rings[0]!.map((s) => s.ax), h.rings[0]!.map((s) => s.az)];
	return {
		...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
		...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
	};
};
const both = (a: Box, b: Box): Box => ({
	...{ minX: Math.min(a.minX, b.minX), maxX: Math.max(a.maxX, b.maxX) },
	...{ minZ: Math.min(a.minZ, b.minZ), maxZ: Math.max(a.maxZ, b.maxZ) }
});
/** The tile a house belongs to: the one its middle lies in. Houses that some part takes the place of
 * are a tile of their own beside it, or two parts could not come and go by themselves there. */
export function homeOf(h: House, taken: Town['taken']): TileId {
	const { minX, maxX, minZ, maxZ } = boxed(h);
	const at = tileAt((minX + maxX) / 2, (minZ + maxZ) / 2);
	const [by] = takersOf(taken[h.i]!);
	return by === undefined ? at : `${at}-${by}`;
}
/** The numbers in a house's bits; the map has no house that two parts want. */
function takersOf(bits: number): number[] {
	const all = Array.from({ length: 16 }, (_, k) => k).filter((k) => bits & (1 << k));
	if (all.length > 1) throw new Error(`a house has several takers: ${all.join()}`);
	return all;
}

/** The ground floors that are not one level piece, and the ways and floors under some houses. */
function landUnder(list: House[], own: number, ways: WayIn[], by: ReadonlyMap<number, House>) {
	const [at, lifts, foot, kind, over]: number[][] = [[], [], [], [], []];
	list.slice(0, own).forEach((h, i) => {
		frontsOf(h).forEach(({ foot: row, grid, length, facing, stretches }, n) => {
			const lift = facing === 'joined' ? 0 : liftOf(h, stretches, length);
			const [one] = row;
			const level = row.length === 1 && one!.role !== 'bare' && !one!.lift && one!.to === length;
			if (level && !lift) return;
			at!.push(i, n, row.length);
			lifts!.push(lift);
			for (const p of row) {
				foot!.push(p.from, p.to, p.lift, p.top);
				const bits = (p.door ? BITS.door : 0) | (p.top === grid.ground ? BITS.ground : 0);
				kind!.push(ROLES.indexOf(p.role) | bits | (p.over ? BITS.over : 0));
				if (p.over) over!.push(p.over.from, p.over.to);
			}
		});
	});
	const [bed, bedMany]: number[][] = [[], []];
	for (const way of ways) {
		const heard = bedUnder(way, by);
		const mine = list.findIndex((h) => h.i === way.outer.house) < own;
		bedMany!.push(mine ? heard.length : 0);
		if (mine) bed!.push(...heard);
	}
	return {
		...{ footAt: new Uint16Array(at!), footLift: new Float32Array(lifts!) },
		...{ foot: new Float32Array(foot!), footKind: new Uint8Array(kind!) },
		...{ footOver: new Float32Array(over!), bed: new Int16Array(bed!) },
		bedMany: new Uint16Array(bedMany!)
	};
}

/** Every height the floor of a gateway asks for, millimetres over its street's end, each once. */
function bedUnder(way: WayIn, by: ReadonlyMap<number, House>): number[] {
	const heard: number[] = [];
	const known = new Set<string>();
	const outer = by.get(way.outer.house)!;
	const under = outer.land!.under?.(way) ?? outer.land!.height;
	const asked = (x: number, z: number) => {
		const y = under(x, z);
		const key = spotKey(x, z);
		if (!known.has(key)) heard.push(Math.round((y - way.low) * 1000));
		known.add(key);
		return y;
	};
	const land = { ...outer.land!, under: () => asked };
	shell(new Soup(), way, (i) => (i === outer.i ? { ...outer, land } : by.get(i)));
	return heard;
}

/** The parts of the big lists that belong to some houses, numbered anew from 0. */
function rowsFor(list: House[], c: Baked, rows: Map<number, Rows>): Arrays {
	const [rings, points, runs, run, roofAt]: number[][] = [[], [], [], [], [0, 0]];
	const [info, tint, style, roofXZ, roofY, roofIndex]: number[][] = [[], [], [], [], [], []];
	const put = (to: number[] | undefined, from: ArrayLike<number>, a: number, b: number) => {
		for (let k = a; k < b; k++) to!.push(from[k]!);
	};
	list.forEach((h, i) => {
		const { first, points: p, runs: r } = rows.get(h.i)!;
		const many = c.rings[first.ring + 1]!;
		rings!.push(i, many);
		put(rings, c.rings, first.ring + 2, first.ring + 2 + many);
		put(points, c.points, first.point * 2, (first.point + p) * 2);
		put(runs, c.runs, first.point, first.point + p);
		put(run, c.run, first.run * 3, (first.run + r) * 3);
		put(info, c.info, h.i * 6, h.i * 6 + 6);
		put(tint, c.tint, h.i * 6, h.i * 6 + 6);
		put(style, c.style, h.i * 4, h.i * 4 + 4);
		const [v0, i0, v1, i1] = c.roofAt.subarray(h.i * 2, h.i * 2 + 4) as unknown as number[];
		put(roofXZ, c.roofXZ, v0! * 2, v1! * 2);
		put(roofY, c.roofY, v0!, v1!);
		put(roofIndex, c.roofIndex, i0!, i1!);
		roofAt!.push(roofY!.length, roofIndex!.length);
	});
	return {
		...{ info: new Float32Array(info!), tint: new Uint8Array(tint!) },
		...{ style: new Uint8Array(style!), rings: new Uint16Array(rings!) },
		...{ points: wound(points!, 2), runs: new Uint8Array(runs!), run: new Uint16Array(run!) },
		...{ roofAt: wound(roofAt!, 2), roofXZ: wound(roofXZ!, 2), roofY: new Int16Array(roofY!) },
		roofIndex: wound(roofIndex!)
	};
}

/** The ways through some houses, with the houses' numbers in their own file. */
function waysFor(list: House[], ways: WayIn[], arrays: Arrays) {
	const at = new Map(list.map((h, i) => [h.i, i]));
	const words = ways.flatMap(({ id, outer, inner }) => {
		const row = [...arrays.ways!.subarray(id * WORDS.way, (id + 1) * WORDS.way)];
		[row[7], row[10]] = [at.get(outer.house)!, at.get(inner.house)!];
		return row;
	});
	return {
		ways: new Int32Array(words),
		wayHouses: new Int32Array(ways.flatMap((w) => w.houses.map((i) => at.get(i)!))),
		wayLand: new Float32Array(ways.flatMap((w) => [w.low, w.far, w.steps]))
	};
}

/** All tiles that have a house, by their name. */
export function cutHouses({ arrays, houses, taken, takers }: Town): Map<TileId, HouseFile> {
	const c = arrays as unknown as Baked;
	const [rows, by] = [rowsOf(c), new Map(houses.map((h) => [h.i, h]))];
	const homes = new Map<TileId, { own: House[]; sheds: number[] }>();
	const home = (id: TileId) => {
		const known = homes.get(id) ?? { own: [], sheds: [] };
		homes.set(id, known);
		return known;
	};
	for (const h of houses) home(homeOf(h, taken)).own.push(h);
	const sheds = (arrays.sheds ?? []) as ArrayLike<number>;
	for (let k = 0; k < sheds.length; k += 8)
		for (let n = 0; n < 8; n++)
			home(tileAt(sheds[k]! / 100, sheds[k + 1]! / 100)).sheds.push(sheds[k + n]!);
	const stops = stopsOf(arrays);
	const out = new Map<TileId, HouseFile>();
	for (const [id, { own, sheds }] of [...homes].sort(([a], [b]) => (a < b ? -1 : 1))) {
		if (!own.length) throw new Error(`tile ${id} has sheds and no house`);
		const inside = new Set(own.map((h) => h.i));
		const ways = [...new Set(own.flatMap((h) => h.land!.ways))].sort((a, b) => a.id - b.id);
		const guests = [...new Set(ways.flatMap((w) => w.houses))].filter((i) => !inside.has(i));
		const list = [...own, ...guests.map((i) => by.get(i)!)];
		const solid = stops(
			id,
			own.map((h) => h.i)
		);
		out.set(id, {
			meta: {
				own: own.length,
				box: [...own.map(boxed), ...solid.boxes].reduce(both),
				until: solid.until,
				instead: takers[Number(id.split('-')[1])]
			},
			arrays: {
				...solid.arrays,
				...rowsFor(list, c, rows),
				...waysFor(list, ways, arrays),
				...landUnder(list, own.length, ways, by),
				sheds: new Int32Array(sheds),
				ids: new Uint16Array(list.map((h) => h.i))
			}
		});
	}
	return out;
}
