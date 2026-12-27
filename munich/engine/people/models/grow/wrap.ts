// Lays a skin or a cloth around a field: from an axis rays go out to the surface, ring above ring.
// Cloth stands off by its ease, hangs straight down from wherever it last touched the body, and
// lies in folds. Every point knows how open to the sky it is and which bones carry it.
import { type Hold, type Ring, unit, type V3 } from '../shape';
import { type Field, soft } from './field';

export type Wrap = {
	field: Field;
	/** What throws shade on it; the field itself if left out. */
	whole?: Field;
	/** Heights of the rings from the lowest up, and points in each. */
	rows: readonly number[];
	sides: number;
	/** Middle of a ring in x and z. */
	axis: (y: number) => readonly [number, number];
	/** Half width the rays start along instead of from one point, for what is broad and flat. */
	broad?: (y: number) => number;
	/** 0 spreads the points evenly, above it they gather at the front. */
	dense?: number;
	/** Metres a point lies lower or higher than its ring, by how far in front it is, 0 to 1. */
	tilt?: (y: number, front: number) => number;
	ease?: (y: number, front: number) => number;
	/** Metres cloth may pull in per metre it hangs down; left out, it follows the skin. */
	hang?: (y: number) => number;
	/** Metres folds stand out; `round` is the angle from the front, right is positive. */
	fold?: (round: number, y: number) => number;
	most: (y: number, way: V3) => number;
	hold: (p: V3) => Hold;
	/** The field that says so, if it is not the one the rays look for. */
	skin?: Field;
	/** Above this height the field says which way is out, so that two skins meet without a seam. */
	melts?: number;
};

/** The angle of a point: 0 is the front, right is positive. It starts at the back, as `oval` does. */
export function rounds(sides: number, dense = 0): number[] {
	return Array.from({ length: sides }, (_, i) => {
		const u = 1 - (i / sides) * 2;
		return Math.PI * (u * (1 - dense) + u ** 3 * dense);
	});
}

const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export function wrap(w: Wrap): Ring[] {
	const { field, rows, sides, axis, tilt, ease, hang, fold, melts = 9 } = w;
	const angles = rounds(sides, w.dense);
	const grid: V3[][] = [];
	let above: number[] = [];
	// From the top down, because cloth hangs from what is above it.
	for (let r = rows.length - 1; r >= 0; r--) {
		const y = rows[r]!;
		const [mx, cz] = axis(y);
		const wide = w.broad?.(y) ?? 0;
		const out: number[] = [];
		grid[r] = angles.map((a, i): V3 => {
			const front = (1 + Math.cos(a)) / 2;
			const way: V3 = [Math.sin(a), 0, -Math.cos(a)];
			const cx = mx + way[0] * wide;
			const at = y + (tilt?.(y, front) ?? 0);
			const most = w.most(y, way);
			let far = Math.min(field.reach([cx, at, cz], way, most) + (ease?.(y, front) ?? 0), most);
			if (hang && above.length) far = Math.max(far, above[i]! - hang(y) * (rows[r + 1]! - y));
			far = Math.min(far, most);
			out.push(far);
			far += fold?.(a, y) ?? 0;
			return [cx + way[0] * far, at, cz + way[2] * far];
		});
		above = out;
	}
	const at = (r: number, i: number) => grid[r]![(i + sides) % sides]!;
	const whole = w.whole ?? field;
	return grid.map((points, r): Ring => {
		const [low, high] = [Math.max(r - 1, 0), Math.min(r + 1, rows.length - 1)];
		const melt = soft(melts, melts + 0.05, rows[r]!);
		const normals = points.map((p, i): V3 => {
			const n =
				melt < 1 ? unit(cross(less(at(r, i + 1), at(r, i - 1)), less(at(high, i), at(low, i)))) : p;
			if (!melt) return n;
			const f = (w.skin ?? field).out(p);
			return melt === 1
				? f
				: unit([0, 1, 2].map((k) => n[k]! + (f[k]! - n[k]!) * melt) as unknown as V3);
		});
		return {
			points,
			normals,
			holds: points.map(w.hold),
			shades: points.map((p, i) => whole.open(p, normals[i]!))
		};
	});
}

/** The edge of a cloth: it turns in over its own thickness and is dark inside. */
export function hem(edge: Ring, thick: number, deep: number, up: boolean): Ring[] {
	const { points, holds, normals } = edge;
	const [mx, mz] = [0, 2].map((k) => points.reduce((s, p) => s + p[k]!, 0) / points.length);
	const inner = (wide: number, high: number, shade: number, turn: number): Ring => ({
		points: points.map(([x, y, z]): V3 => {
			const [dx, dz] = [x - mx!, z - mz!];
			const far = Math.hypot(dx, dz) || 1;
			const k = Math.max(1 - wide / far, 0.05);
			return [mx! + dx * k, y + (up ? high : -high), mz! + dz * k];
		}),
		normals: normals!.map((n): V3 => unit([n[0] * turn, up ? -0.6 : 0.6, n[2] * turn])),
		holds,
		shades: points.map(() => shade)
	});
	return [inner(thick, thick * 0.4, 0.5, 0.3), inner(thick * 1.3, deep, 0.16, -1)];
}

/** Heights from `from` to `to`: all of `list` between them, thinned out for plainer models. */
export function heights(list: readonly number[], from: number, to: number, keep = 1): number[] {
	const inside = list.filter((y) => y > from + 0.008 && y < to - 0.008);
	return [from, ...inside.filter((_, i) => i % keep === keep - 1 || keep === 1), to];
}

function dot(x: number, y: number): number {
	const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
	return h - Math.floor(h);
}
/** Soft chance over a plane, 0 to 1. */
export function noise(x: number, y: number): number {
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [u, v] = [soft(0, 1, x - i), soft(0, 1, y - j)];
	const low = dot(i, j) + (dot(i + 1, j) - dot(i, j)) * u;
	const high = dot(i, j + 1) + (dot(i + 1, j + 1) - dot(i, j + 1)) * u;
	return low + (high - low) * v;
}
/** A ridge where the noise passes its middle: how cloth folds, sharp on top and wide between. */
export const ridge = (x: number, y: number): number => (1 - Math.abs(noise(x, y) * 2 - 1)) ** 2;
