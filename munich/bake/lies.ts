// What lies on the ground at a place, asked of the baked ground itself: whoever puts a tree or a
// lamp somewhere, and whoever checks where they stand, sees the same roads and the same water.
import { CORE, inBox, type Pt, WORLD } from '../city/geo';
import type { Surface } from '../city/layers';
import type { Arrays } from '../city/pack';
import { KINDS } from '../engine/ground/kinds';

const CELL = 8;
const COLS = Math.ceil((WORLD.maxX - WORLD.minX) / CELL);
const ROWS = Math.ceil((WORLD.maxZ - WORLD.minZ) / CELL);
/** Numbers the bake writes for each piece of ground (bake/ground.ts). */
const WORDS = 9;

const held = (v: number, most: number) => Math.min(Math.max(Math.floor(v / CELL), 0), most - 1);
const col = (x: number) => held(x - WORLD.minX, COLS);
const row = (z: number) => held(z - WORLD.minZ, ROWS);

/** Every triangle once, six numbers each: the centre's fine ones, and those around it. */
function triangles(arrays: Arrays): { tri: Float32Array; kind: Uint8Array } {
	const { pieces, xz, index, kinds } = arrays as unknown as Record<string, ArrayLike<number>>;
	const [tri, kind]: [number[], number[]] = [[], []];
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const at = (k: number) => pieces![p + k]!;
		const [x0, z0, size] = [at(2), at(3), at(4)];
		// The centre is baked twice; whoever stands in it sees the pieces of zone 1.
		if (at(1) !== 1 && inBox(x0 + size / 2, z0 + size / 2, CORE)) continue;
		for (let i = at(7); i < at(7) + at(8); i++) {
			const v = (at(5) + index![i]!) * 2;
			tri.push(x0 + (xz![v]! / 65535) * size, z0 + (xz![v + 1]! / 65535) * size);
			if ((i - at(7)) % 3 === 0) kind.push(kinds![p / WORDS]!);
		}
	}
	return { tri: Float32Array.from(tri), kind: Uint8Array.from(kind) };
}

/** The triangles of each square one after the other, and where each square's begin. */
function sorted(tri: Float32Array): { from: Uint32Array; list: Uint32Array } {
	const count = tri.length / 6;
	const each = (t: number, put: (cell: number) => void) => {
		const [a, b, c, d, e, f] = [0, 1, 2, 3, 4, 5].map((k) => tri[t * 6 + k]!) as number[];
		for (let j = row(Math.min(b!, d!, f!)); j <= row(Math.max(b!, d!, f!)); j++)
			for (let i = col(Math.min(a!, c!, e!)); i <= col(Math.max(a!, c!, e!)); i++)
				put(j * COLS + i);
	};
	const from = new Uint32Array(COLS * ROWS + 1);
	for (let t = 0; t < count; t++) each(t, (c) => from[c + 1]!++);
	for (let c = 0; c < COLS * ROWS; c++) from[c + 1]! += from[c]!;
	const next = from.slice();
	const list = new Uint32Array(from[COLS * ROWS]!);
	for (let t = 0; t < count; t++)
		each(t, (c) => {
			list[next[c]!++] = t;
		});
	return { from, list };
}

/** Answers with the number of the kind of ground at a place, or -1 where the map has none. */
export function kindsAt(arrays: Arrays): (x: number, z: number) => number {
	const { tri, kind } = triangles(arrays);
	const { from, list } = sorted(tri);
	return (x, z) => {
		if (!inBox(x, z, WORLD)) return -1;
		const cell = row(z) * COLS + col(x);
		for (let k = from[cell]!; k < from[cell + 1]!; k++) {
			const t = list[k]! * 6;
			const side = (a: number, b: number) =>
				(tri[t + b]! - tri[t + a]!) * (z - tri[t + a + 1]!) -
				(tri[t + b + 1]! - tri[t + a + 1]!) * (x - tri[t + a]!);
			const [s, u, v] = [side(0, 2), side(2, 4), side(4, 0)];
			if (Math.min(s, u, v) >= -1e-6 || Math.max(s, u, v) <= 1e-6) return kind[list[k]!]!;
		}
		return -1;
	};
}

export type SurfaceAt = (x: number, z: number) => Surface | null;
export function surfacesAt(arrays: Arrays): SurfaceAt {
	const at = kindsAt(arrays);
	return (x, z) => KINDS[at(x, z)]?.surface ?? null;
}

const ROUND = Array.from({ length: 16 }, (_, k): Pt => {
	const a = (k * Math.PI) / 8;
	return [Math.cos(a), Math.sin(a)];
});
const NOT: readonly (Surface | null)[] = ['asphalt', 'cycle', 'tram', 'rail', 'water'];

/** The nearest place where a trunk or a bush may stand, or null when none is within `far` metres. */
export function rooted(at: SurfaceAt, [x, z]: Pt, room = 0.35, far = 3): Pt | null {
	const free = (px: number, pz: number) =>
		!NOT.includes(at(px, pz)) &&
		ROUND.every(([c, s], k) => k % 2 || !NOT.includes(at(px + c * room, pz + s * room)));
	if (free(x, z)) return [x, z];
	for (let r = 0.25; r <= far; r += 0.25)
		for (const [c, s] of ROUND) if (free(x + c * r, z + s * r)) return [x + c * r, z + s * r];
	return null;
}

/** Whether a bed lies mostly on a road, on rails or in water: a fault of the map. A hedge is a wall
 * for whoever drives there, so a third of it is enough. */
export const drownedOf = (at: SurfaceAt, ring: readonly Pt[], hedge = false): boolean =>
	ring.filter(([x, z]) => NOT.includes(at(x, z))).length > ring.length / (hedge ? 3 : 2);
