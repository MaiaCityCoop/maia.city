// A smooth hull around the body for cutting cloth. Every slice is the hull a tape would find drawn
// tight around it, 6 mm further out, and slices melt into each other: it knows how broad and deep a
// person is at every height and nothing else.
import { ARM_AXIS } from '../../engine/people/models/arms';
import { BODY, type Source } from './source';
import { share } from './cut';

export const CLEAR = 0.006;
/** What a straight line between two rows or two directions may cut off. */
const BETWEEN = 0.0035;
/** Heights from, to, how many, and how many directions; the trunk is the same left and right. */
export const HULLS = {
	trunk: { from: 0.76, to: 1.54, rows: 40, round: 24 },
	arm: { from: 0.9, to: 1.44, rows: 28, round: 16 },
	leg: { from: 0.06, to: 0.9, rows: 43, round: 16 }
} as const;
export type HullName = keyof typeof HULLS;
const PARTS_OF = {
	trunk: ['hips', 'chest', 'neck', 'thighL', 'thighR'],
	arm: ['upperR', 'foreR'],
	leg: ['thighR', 'shinR']
} as const;
export const axisOf = (name: HullName, y: number): readonly [number, number] =>
	name === 'arm' ? ARM_AXIS(y) : name === 'leg' ? [0.09, 0.004] : [0, 0.008];

function slice(name: HullName, points: readonly [number, number][]): number[] {
	const { round } = HULLS[name];
	const angle = (k: number) => (k / round) * Math.PI * 2;
	// How far the slice reaches in each direction, and from that the way to its hull.
	const FINE = round * 3;
	const reach = Array.from({ length: FINE }, (_, k) => {
		const a = (k / FINE) * Math.PI * 2;
		return Math.max(0.01, ...points.map(([x, z]) => x * Math.sin(a) + z * Math.cos(a)));
	});
	return Array.from({ length: round }, (_, k) => {
		let own = Infinity;
		for (let j = 0; j < FINE; j++) {
			const c = Math.cos(angle(k) - (j / FINE) * Math.PI * 2);
			if (c > 0.15) own = Math.min(own, reach[j]! / c);
		}
		return own;
	});
}

/** Metres from the axis to the hull: rows from below, in each `round` directions. */
export function hull(s: Source, p: Float64Array, name: HullName): Float64Array {
	const { from, to, rows, round } = HULLS[name];
	const step = (to - from) / (rows - 1);
	const own: number[][] = Array.from({ length: rows }, () => []);
	for (let i = 0; i < BODY; i++) {
		if (share(s, i, PARTS_OF[name]) < 0.5) continue;
		// A point belongs to every slice within three quarters of a step.
		const at = (p[i * 3 + 1]! - from) / step;
		for (let r = Math.ceil(at - 1.2); r <= at + 1.2; r++) own[r]?.push(i);
	}
	const raw = own.map((list, r) => {
		const [ax, az] = axisOf(name, from + r * step);
		const points = list.flatMap((i): [number, number][] => {
			const [x, z] = [p[i * 3]! - ax, p[i * 3 + 2]! - az];
			return name === 'trunk'
				? [
						[x, z],
						[-x, z]
					]
				: [[x, z]];
		});
		return points.length > 2 ? slice(name, points) : null;
	});
	const known = raw.map((row, r) => row ?? raw[r - 1] ?? raw.find((other) => other)!);
	const out = new Float64Array(rows * round);
	for (let r = 0; r < rows; r++)
		for (let k = 0; k < round; k++) {
			const at = (d: number) => known[Math.min(Math.max(r + d, 0), rows - 1)]![k]!;
			const mild = (at(-2) + 2 * at(-1) + 3 * at(0) + 2 * at(1) + at(2)) / 9;
			out[r * round + k] = Math.max(mild, at(0)) + CLEAR + BETWEEN;
		}
	return out;
}
