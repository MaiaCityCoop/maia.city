// The whole city from afar, out of one small file. It is on the card before anything finer comes
// and stays there: a tile's far houses hide in the frame that shows its near ones, no sooner. A
// corner is eight bytes: its place in steps of ten centimetres and the number of its house, whose
// colours lie in a small picture. Which way a wall looks the shader sees for itself.
import type { Pt } from '../../../city/geo';
import { WORLD } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import type { Sheet } from '../contract';
import { unwound } from '../wire';
import { lidOver, SHAPES } from './lid';

/** Metres of one step of every height in the file. */
export const HIGH = 0.5;
/** Steps in half a turn of a ridge. */
export const TURN = 180;
/** Metres of one step of a corner, and the place all corners are counted from. */
export const STEP = 0.1;
export const ORIGIN = [WORLD.minX - 200, -60, WORLD.minZ - 200] as const;
/** Metres every wall goes on under the ground. */
const SUNK = 1;
/** Dots along one side of the picture of the houses' colours. */
export const SIDE = 162;

export type FarFile = Arrays;
export type FarTown = {
	/** One sheet per tile, in the order of the file; none for a tile without houses. */
	sheets: (Sheet | undefined)[];
	/** Four words per house: colour of its walls and share of glass, of its roof and what covers it. */
	paint: Uint32Array;
};

const full = (short: number): [number, number, number] => [
	Math.round((((short >> 11) & 31) * 255) / 31),
	Math.round((((short >> 5) & 63) * 255) / 63),
	Math.round(((short & 31) * 255) / 31)
];

function painted(f: FarFile): Uint32Array {
	const paint = new Uint32Array(SIDE * SIDE * 4);
	const bytes = new Uint8Array(paint.buffer);
	if (f.high!.length > SIDE * SIDE) throw new Error('more houses than their picture has room for');
	for (let i = 0; i < f.high!.length; i++) {
		bytes.set([...full(f.wall![i]!), f.glass![i]!, ...full(f.roof![i]!), f.cover![i]!], i * 16);
	}
	return paint;
}

/** Corners and triangles of one tile, as they come. */
class Heap {
	readonly at: number[] = [];
	readonly index: number[] = [];
	corner(x: number, y: number, z: number, which: number): number {
		const [ox, oy, oz] = ORIGIN;
		const step = (v: number, o: number) => Math.round((v - o) / STEP);
		this.at.push(step(x, ox), step(y, oy), step(z, oz), which);
		return this.at.length / 4 - 1;
	}
	sheet(): Sheet | undefined {
		if (!this.at.length) return undefined;
		const array = new Uint16Array(this.at);
		const [low, high] = [
			[1e9, 1e9, 1e9],
			[0, 0, 0]
		];
		for (let i = 0; i < array.length; i++) {
			if (i % 4 === 3) continue;
			low[i % 4] = Math.min(low[i % 4]!, array[i]!);
			high[i % 4] = Math.max(high[i % 4]!, array[i]!);
		}
		const ball = low.map((v, k) => (v + high[k]!) / 2) as [number, number, number];
		return {
			rows: [{ name: 'position', array, size: 4 }],
			index: new Uint16Array(this.index),
			ball: [...ball, Math.hypot(...low.map((v, k) => (high[k]! - v) / 2))]
		};
	}
}

type Plain = { rings: Pt[][]; hidden: (corner: number) => boolean; base: number };

/** Walls all round, but for those a neighbour hides. */
function walls(heap: Heap, { rings, hidden, base }: Plain, high: number, which: number): void {
	let first = 0;
	for (const ring of rings) {
		const pairs = new Map<number, [number, number]>();
		const pair = (i: number) => {
			let known = pairs.get(i);
			if (!known) {
				const [x, z] = ring[i]!;
				const low = heap.corner(x, base - SUNK, z, which);
				pairs.set(i, (known = [low, heap.corner(x, base + high, z, which)]));
			}
			return known;
		};
		for (let i = 0; i < ring.length; i++) {
			if (hidden(first + i)) continue;
			const [[a, up], [b, over]] = [pair(i), pair((i + 1) % ring.length)];
			heap.index.push(b, a, up, b, up, over);
		}
		first += ring.length;
	}
}

function lid(heap: Heap, house: Plain, f: FarFile, i: number, eaves: number): void {
	const rise = f.rise![i]! * HIGH;
	const angle = (f.turn![i]! / TURN) * Math.PI;
	for (const { spots, faces, wall } of lidOver(house.rings, SHAPES[f.shape![i]!]!, angle)) {
		const at = spots.map(([x, z, up]) =>
			heap.corner(x, eaves + up * rise, z, i * 2 + (wall ? 0 : 1))
		);
		for (let k = 0; k < faces.length; k += 3) {
			const [a, b, c] = [faces[k]!, faces[k + 1]!, faces[k + 2]!];
			const [p, q, r] = [spots[a]!, spots[b]!, spots[c]!];
			// Seen from above it turns the other way than on a map whose second axis runs north.
			const turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
			if (wall || turn > 0) heap.index.push(at[b]!, at[a]!, at[c]!);
			else heap.index.push(at[a]!, at[b]!, at[c]!);
		}
	}
}

/** Builds it. */
export function farTown(f: FarFile): FarTown {
	const [x, z] = [unwound(f.x as Uint8Array, Int32Array), unwound(f.z as Uint8Array, Int32Array)];
	const base = unwound(f.base as Uint8Array, Int32Array);
	const sheets: FarTown['sheets'] = [];
	let [i, ring, spot] = [0, 0, 0];
	for (const many of f.many!) {
		const heap = new Heap();
		for (const end = i + many; i < end; i++) {
			const from = spot;
			const rings = Array.from({ length: f.rings![i]! }, () =>
				Array.from({ length: f.corners![ring++]! }, (): Pt => [x[spot]!, z[spot++]!])
			);
			const hidden = (k: number) => !!(f.hidden![(from + k) >> 3]! & (1 << ((from + k) & 7)));
			const house = { rings, hidden, base: base[i]! * HIGH };
			const high = f.high![i]! * HIGH;
			walls(heap, house, high, i * 2);
			lid(heap, house, f, i, house.base + high);
		}
		sheets.push(heap.sheet());
	}
	return { sheets, paint: painted(f) };
}
