// The ground under the gateways as it is drawn. Outside the centre the map's triangles are long and
// leave the land by up to 16 cm: a floor that keeps to the land lets them come up through it.
import { CORE, inBox } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { bends, bent, type Corner } from '../../ground/bend';
import { placeIn, type WayIn } from '../plan';

/** Numbers the bake writes for each piece of ground (bake/ground.ts). */
const WORDS = 9;
/** Metres of one square of the list in which the ways are looked up. */
const SQUARE = 128;
type Facet = readonly [Corner, Corner, Corner];
type Reach = { way: WayIn; x0: number; z0: number; x1: number; z1: number };

/** The box round a way's floor, a little of the pavement and of the yard with it. */
function reachOf(way: WayIn): Reach {
	const spots = [-1, way.length + 1].flatMap((t) =>
		[-1, 1].map((side) => placeIn(way, t, side * (way.wide / 2 + 0.5)))
	);
	const [x, z] = [0, 1].map((k) => spots.map((p) => p[k]!)) as [number[], number[]];
	return {
		way,
		...{ x0: Math.min(...x), x1: Math.max(...x) },
		...{ z0: Math.min(...z), z1: Math.max(...z) }
	};
}

/** Every square of the list that a box touches. */
function* squares(x0: number, z0: number, x1: number, z1: number): Generator<string> {
	for (let i = Math.floor(x0 / SQUARE); i <= Math.floor(x1 / SQUARE); i++)
		for (let j = Math.floor(z0 / SQUARE); j <= Math.floor(z1 / SQUARE); j++) yield `${i},${j}`;
}

/** The height at a place on the one of some triangles that lies there, or null. */
function onto(facets: readonly Facet[], height: HeightAt, x: number, z: number): number | null {
	for (const [a, b, c] of facets) {
		const whole = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
		const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / whole;
		const v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / whole;
		if (!(u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001)) continue;
		const [p, q, r] = [a, b, c].map((k) => height(k.x, k.z) + k.lift) as [number, number, number];
		return p + (q - p) * u + (r - p) * v;
	}
	return null;
}

/** For each way the ground that is drawn under it, where that is not simply the land. Only the
 * triangles that lie under a way are looked at: a tenth of a second for the whole city. */
export function groundUnder(
	arrays: Arrays,
	ways: readonly WayIn[],
	height: HeightAt
): (way: WayIn) => HeightAt {
	const list = new Map<string, Reach[]>();
	for (const r of ways.map(reachOf))
		for (const key of squares(r.x0, r.z0, r.x1, r.z1)) list.set(key, [...(list.get(key) ?? []), r]);
	const { pieces, xz, index, lift } = arrays as Record<string, ArrayLike<number>>;
	const under = new Map<number, Facet[]>();
	/** Whether the land in a square of the map bends: several pieces of ground share one. */
	const bend = new Map<string, boolean>();
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const [zone, x0, z0, size, v0, , i0, n] = Array.from(
			{ length: 8 },
			(_, k) => pieces![p + 1 + k]!
		);
		if (zone === 1 || inBox(x0! + size! / 2, z0! + size! / 2, CORE)) continue;
		const own = new Set<Reach>();
		for (const key of squares(x0!, z0!, x0! + size! - 0.01, z0! + size! - 0.01))
			for (const r of list.get(key) ?? [])
				if (r.x1 > x0! && r.x0 < x0! + size! && r.z1 > z0! && r.z0 < z0! + size!) own.add(r);
		if (!own.size) continue;
		const corner = (i: number): Corner => {
			const at = v0! + index![i]!;
			return {
				x: x0! + (xz![at * 2]! / 65535) * size!,
				z: z0! + (xz![at * 2 + 1]! / 65535) * size!,
				lift: (lift![at]! - 128) / 100
			};
		};
		/** The least and the most of three corners along x or z, in metres. */
		const span = (i: number, k: 0 | 1): [number, number] => {
			const at = (n: number) => xz![(v0! + index![n]!) * 2 + k]!;
			const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
			const from = k ? z0! : x0!;
			const metre = size! / 65535;
			return [from + Math.min(a, b, c) * metre, from + Math.max(a, b, c) * metre];
		};
		for (let i = i0!; i < i0! + n!; i += 3) {
			const [[xa, xb], [za, zb]] = [span(i, 0), span(i, 1)];
			for (const r of own) {
				if (xb < r.x0 || xa > r.x1 || zb < r.z0 || za > r.z1) continue;
				// The same cuts as in the ground's own mesh: an edge asks nobody but itself.
				const cell = `${x0},${z0},${size}`;
				const bending = bend.get(cell) ?? bends(x0!, z0!, size!, height);
				bend.set(cell, bending);
				const corners = [corner(i), corner(i + 1), corner(i + 2)];
				const made = bending ? bent(corners, [0, 1, 2], height) : [0, 1, 2];
				const facets = under.get(r.way.id) ?? [];
				for (let k = 0; k < made.length; k += 3)
					facets.push([corners[made[k]!]!, corners[made[k + 1]!]!, corners[made[k + 2]!]!]);
				under.set(r.way.id, facets);
			}
		}
	}
	return (way) => {
		const facets = under.get(way.id);
		if (!facets) return height;
		return (x, z) => Math.max(onto(facets, height, x, z) ?? -Infinity, height(x, z));
	};
}
