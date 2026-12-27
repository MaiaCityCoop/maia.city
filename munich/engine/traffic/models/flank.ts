// The curves of a pressed body. A handful of points says what a car is; between them the sheet
// metal runs smoothly, because a reflection shows every kink.
import type { P3 } from './shape';

/** Points of a curve: metres behind the front bumper, and the value there. */
export type Curve = [number, number][];

/** A smooth line through all points that never swings beyond them. */
export function smooth(points: Curve, u: number): number {
	const last = points.length - 1;
	if (u <= points[0]![0]) return points[0]![1];
	if (u >= points[last]![0]) return points[last]![1];
	let i = 0;
	while (u > points[i + 1]![0]) i++;
	const slope = (k: number) =>
		(points[k + 1]![1] - points[k]![1]) / (points[k + 1]![0] - points[k]![0]);
	const at = (k: number): number => {
		if (k === 0) return slope(0);
		if (k === last) return slope(last - 1);
		const [a, b] = [slope(k - 1), slope(k)];
		return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
	};
	const [[x0, y0], [x1, y1]] = [points[i]!, points[i + 1]!];
	const h = x1 - x0;
	const t = (u - x0) / h;
	const [t2, t3] = [t * t, t * t * t];
	return (
		(2 * t3 - 3 * t2 + 1) * y0 +
		(t3 - 2 * t2 + t) * h * at(i) +
		(3 * t2 - 2 * t3) * y1 +
		(t3 - t2) * h * at(i + 1)
	);
}

/** A round line through the middle two of four corners. */
export function through(a: P3, b: P3, c: P3, d: P3, t: number): P3 {
	const [t2, t3] = [t * t, t * t * t];
	return [0, 1, 2].map(
		(k) =>
			0.5 *
			(2 * b[k]! +
				(c[k]! - a[k]!) * t +
				(2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * t2 +
				(3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * t3)
	) as P3;
}

/**
 * How far the side lies behind its widest place, from the sill (0) to the windows (1): tucked in
 * at the sill, hollow over it, full up to one hard crease at the height of the grips, where the light
 * breaks, and in to the glass.
 */
const PRESSED: Curve = [
	[0, 0.052],
	[0.05, 0.03],
	[0.13, 0.013],
	[0.28, 0.009],
	[0.46, 0.016],
	[0.62, 0.0105],
	[0.728, 0],
	[0.75, 0.0045],
	[0.79, 0.0115],
	[0.9, 0.023],
	[1, 0.045]
];
export const pressed = (share: number) => smooth(PRESSED, share);
