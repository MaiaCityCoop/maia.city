// How big the pieces of a shape are and how many triangles they take, before anybody builds them.
// draw/build.ts makes exactly these; a gate holds the two against each other.
import { PIECES, type PieceName } from './contract';

/** Least and most of x, y, z. */
export type Bounds = [number, number, number, number, number, number];
type Numbers = ArrayLike<number>;

/** Corners of a circle: more for a wide one, so that no rim shows its corners. */
export const sides = (r: number): number => (r < 0.03 ? 10 : r < 0.12 ? 18 : r < 0.6 ? 28 : 44);

/** Triangles of one piece; `list` is what stands behind its numbers. */
export function trianglesOf(p: Numbers, list: Numbers): number {
	const [round, wide] = [p[3]!, p[4]!];
	const n = sides(Math.max(wide, p[6]!) / 2);
	const kind: PieceName = PIECES[p[0]!]!;
	if (kind === 'box') return round > 0 ? 44 : 12;
	if (kind === 'cylinder') return round > 0 ? n * 8 : n * 4;
	if (kind === 'ball') return n * 2 * (Math.ceil(n / 2) - 1);
	if (kind === 'ring') return n * 16;
	if (kind === 'lathe') return n * 2 * Math.max(list.length / 2 - 1, 0);
	if (kind === 'tube') return Math.max(list.length / 3 - 1, 0) * 16;
	// A net is one sheet with holes that is seen from both sides.
	if (kind === 'net') return 4;
	const [across, deep, first] = cellsOf(list);
	return 2 * Math.ceil((across * deep - first) / 2);
}

/** A board lays every second square: how many across and deep, and which one comes first. */
export function cellsOf(list: Numbers): readonly [across: number, deep: number, first: 0 | 1] {
	const cells = (v = 8) => Math.min(Math.max(Math.round(v), 1), 64);
	return [cells(list[0]), cells(list[1]), list[2] ? 1 : 0];
}

const matrix = new Float64Array(9);
/** Turns about y, then x, then z. Clockwise from above for yaw, as everywhere in the city. */
export function turned(yaw: number, pitch: number, roll: number, out = matrix): Float64Array {
	const [a, b] = [Math.cos(pitch), Math.sin(pitch)];
	const [c, d] = [Math.cos(-yaw), Math.sin(-yaw)];
	const [e, f] = [Math.cos(-roll), Math.sin(-roll)];
	out[0] = c * e + d * b * f;
	out[1] = d * b * e - c * f;
	out[2] = a * d;
	out[3] = a * f;
	out[4] = a * e;
	out[5] = -b;
	out[6] = c * b * f - d * e;
	out[7] = d * f + c * b * e;
	out[8] = a * c;
	return out;
}

/** The eight corners of a box that has been moved: `[_, x, y, z, yaw, pitch, roll, size]`. */
export function* corners(b: Bounds, at: Numbers): Generator<readonly [number, number, number]> {
	const m = turned(at[4]!, at[5]!, at[6]!, new Float64Array(9));
	const size = at[7]!;
	for (let i = 0; i < 8; i++) {
		const [x, y, z] = [
			b[i & 1 ? 3 : 0]! * size,
			b[i & 2 ? 4 : 1]! * size,
			b[i & 4 ? 5 : 2]! * size
		];
		yield [
			at[1]! + m[0]! * x + m[1]! * y + m[2]! * z,
			at[2]! + m[3]! * x + m[4]! * y + m[5]! * z,
			at[3]! + m[6]! * x + m[7]! * y + m[8]! * z
		];
	}
}

function grow(b: Bounds, x: number, y: number, z: number): void {
	if (!(b[0] <= x)) b[0] = x;
	if (!(b[1] <= y)) b[1] = y;
	if (!(b[2] <= z)) b[2] = z;
	if (!(b[3] >= x)) b[3] = x;
	if (!(b[4] >= y)) b[4] = y;
	if (!(b[5] >= z)) b[5] = z;
}

/** Makes the bounds wide enough for one more piece. */
export function boundsOf(p: Numbers, list: Numbers, b: Bounds): void {
	const [w, h, d] = [p[4]! / 2, p[5]! / 2, p[6]! / 2];
	let own: Bounds = [-w, -h, -d, w, h, d];
	const kind = PIECES[p[0]!]!;
	if (kind === 'lathe' || kind === 'tube') {
		// Its list says where it goes: radius and height, or points of a line.
		own = [0, 0, 0, 0, 0, 0].fill(Number.NaN) as Bounds;
		if (kind === 'lathe')
			for (let i = 0; i + 1 < list.length; i += 2)
				for (const s of [-1, 1]) grow(own, s * list[i]!, list[i + 1]!, s * list[i]!);
		else
			for (let i = 0; i + 2 < list.length; i += 3)
				for (const s of [-w, w]) grow(own, list[i]! + s, list[i + 1]! + s, list[i + 2]! + s);
		if (Number.isNaN(own[0])) own.fill(0);
	}
	const at = [0, p[7]!, p[8]!, p[9]!, p[10]!, p[11]!, p[12]!, 1];
	for (const [x, y, z] of corners(own, at)) grow(b, x, y, z);
}
