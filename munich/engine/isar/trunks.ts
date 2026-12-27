// The map knows trees and paths from different hands, so some trunks stand in the middle of a path.
// Nobody would have laid it so: such a tree steps aside to the edge, where the row stands. And a
// few trees no map has: single old ones on the lawns, and the poplars at the museum island's head.
import type { Pt } from '../../city/geo';
import type { Arrays } from '../../city/pack';
import { chance } from '../people/random';
import { SPECIES, type Species } from '../plants/species';
import { onCourse, placeAt } from './course';
import { Near, ours, waysOf } from './ways';

/** Metres a trunk keeps from the edge of a path. */
export const ROOM = 0.55;
const STEPS = 24;

/** The nearest place beside every path, looked for in rings; null where there is none. */
function aside(near: Near, x: number, z: number): Pt | null {
	for (let r = 0.3; r < 9; r += 0.3)
		for (let k = 0; k < STEPS; k++) {
			const a = (k / STEPS) * Math.PI * 2;
			const [px, pz] = [x + r * Math.cos(a), z + r * Math.sin(a)];
			if (near.off(px, pz) > ROOM) return [px, pz];
		}
	return null;
}

/** Places, heights and crowns are by eye from photographs of the lawns and of the island's head. */
const OWN: readonly [s: number, v: number, kind: Species, tall: number, wide: number][] = [
	[92, 62, 'lime', 17, 13],
	[236, 58, 'robinia', 15, 10],
	[279, 66, 'robinia', 13, 9],
	[404, 47, 'maple', 16, 12],
	[548, 69, 'lime', 19, 14],
	[632, 46, 'robinia', 14, 10],
	[716, 63, 'maple', 15, 12],
	[1036, 50, 'robinia', 16, 11],
	[1330, 60, 'maple', 17, 13],
	[1474, 57, 'lime', 16, 12],
	[1490, 66, 'robinia', 13, 9],
	[1634, 63, 'maple', 18, 14],
	[2040, -42, 'poplar', 27, 5],
	[2046, -37, 'poplar', 24, 4.5],
	[2038, -31, 'poplar', 29, 5.4],
	[2050, -35, 'poplar', 26, 4.8],
	[2062, -46, 'poplar', 28, 5.2]
];

/** Three trees of the map would come to stand on the gravel at the foot of the island's head; here is
 * where the island has room for them. Metres on the map, then down the river and across. */
const STRAY: readonly [x: number, z: number, s: number, v: number][] = [
	[327, 986, 2071, -34],
	[312, 966, 2079, -46],
	[308, 970, 2073, -62]
];
function strayed(x: number, z: number): Pt | null {
	const it = STRAY.find(([ax, az]) => Math.hypot(ax - x, az - z) < 1.2);
	return it ? placeAt(it[2], it[3]) : null;
}

/** The map's rows with our own trees after its trees; lamps and benches follow those. */
function planted(props: Arrays): Arrays {
	const [at, trees] = [props.at as Int32Array, props.trees as Uint16Array];
	const where = OWN.flatMap(([s, v]) => {
		const [x, z] = placeAt(s, v);
		return [at[0]!, Math.round(x * 100), Math.round(z * 100)];
	});
	const size = OWN.flatMap(([, , kind, tall, wide]) => [
		...[SPECIES.indexOf(kind), Math.round(tall * 10), Math.round(wide * 10)]
	]);
	const more = new Int32Array(at.length + where.length);
	more.set(at.subarray(0, trees.length));
	more.set(where, trees.length);
	more.set(at.subarray(trees.length), trees.length + where.length);
	const grown = new Uint16Array(trees.length + size.length);
	grown.set(trees);
	grown.set(size, trees.length);
	return { ...props, at: more, trees: grown } as Arrays;
}

/** The island below the Wittelsbacherbrücke carries old willows as wide as they are high, and scrub
 * around them; the map only knows that trees stand there. */
const ISLAND = { s: [1180, 1258], v: [-6, 28] } as const;
function willow(size: Uint16Array, i: number, s: number, v: number): void {
	if (s < ISLAND.s[0] || s > ISLAND.s[1] || v < ISLAND.v[0] || v > ISLAND.v[1]) return;
	const old = chance(i, 301) < 0.45;
	const tall = old ? 15 + 5 * chance(i, 302) : 3.4 + 2.6 * chance(i, 302);
	const wide = old ? tall * (0.72 + 0.2 * chance(i, 303)) : tall * 1.1;
	size.set([SPECIES.indexOf(old ? 'robinia' : 'bush'), tall * 10, wide * 10], i);
}

/** What stands along the southern walk, with every trunk, lamp and bin beside the paths. */
export function besidePaths(map: Arrays, streets: { meta: unknown; arrays: Arrays }): Arrays {
	const props = planted(map);
	const at = props.at as Int32Array;
	const near = new Near(waysOf(streets));
	for (let i = 0; i < at.length; i += 3) {
		const [x, z] = [at[i + 1]! / 100, at[i + 2]! / 100];
		if (z < 644 || x > 900) continue;
		const c = onCourse(x, z);
		if (!c || !ours(...c)) continue;
		if (i < props.trees!.length) willow(props.trees as Uint16Array, i, ...c);
		const beside = near.off(x, z) > ROOM ? null : aside(near, x, z);
		const lost = strayed(...(beside ?? ([x, z] as const)));
		const free = lost ? aside(near, ...lost) : beside;
		if (!free) continue;
		at[i + 1] = Math.round(free[0] * 100);
		at[i + 2] = Math.round(free[1] * 100);
	}
	return { ...props, at } as Arrays;
}

/** For any place: metres to the nearest trunk of the walk, up to three; farther away it says 3. */
export function trunksOf({ at, trees }: Arrays): (x: number, z: number) => number {
	const where = at as Int32Array;
	const cells = new Map<number, number[]>();
	const key = (x: number, z: number) => Math.floor(x / 3) * 10000 + Math.floor(z / 3);
	for (let i = 0; i < trees!.length; i += 3) {
		const [x, z] = [where[i + 1]! / 100, where[i + 2]! / 100];
		if (z < 640 || x > 900) continue;
		const list = cells.get(key(x, z));
		if (list) list.push(x, z);
		else cells.set(key(x, z), [x, z]);
	}
	return (x, z) => {
		let best = 3;
		for (let a = -3; a <= 3; a += 3)
			for (let b = -3; b <= 3; b += 3) {
				const list = cells.get(key(x + a, z + b)) ?? [];
				for (let k = 0; k < list.length; k += 2)
					best = Math.min(best, Math.hypot(list[k]! - x, list[k + 1]! - z));
			}
		return best;
	};
}
