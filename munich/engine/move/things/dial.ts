// A round clock that shines by itself: its scale is part of the dashboard, its hand is a thing of
// its own that turns with the speed.
import { type Motion, type P3, Shape } from '../../traffic/models/shape';
import { glowing, type Ink } from '../paint';

/** Half of the sweep from nought to the end, in radians, and what the end stands for in m/s. */
const HALF = 2.1;
const END = 240 / 3.6;

/** How far the hand has turned from pointing up, clockwise for whoever reads it. */
export const handAt = (v: number): number => -HALF + 2 * HALF * Math.min(Math.abs(v) / END, 1);

/** Draws a scale. `at` gives the place of a point `right` and `up` of the middle. */
export function scale(
	s: Shape,
	at: (right: number, up: number) => P3,
	r: number,
	red = 99,
	motion: Motion = 'still',
	pivot: P3 = [0, 0, 0]
): void {
	for (let i = 0; i <= 24; i++) {
		// Round from lower left over the top to lower right.
		const a = -HALF + (i / 24) * 2 * HALF;
		const main = i % 4 === 0;
		const w = r * (main ? 0.027 : 0.015);
		const p = (d: number, side: number) =>
			at(Math.sin(a) * d + Math.cos(a) * side, Math.cos(a) * d - Math.sin(a) * side);
		const ink: Ink = i > red ? 'red' : 'white';
		const low = r * (main ? 0.8 : 0.9);
		glowing(s, ink, p(low, w), p(r, w), p(r, -w), p(low, -w), motion, pivot);
	}
}

/** The hand of a dial of 34 mm, pointing up and facing back along z. */
export function needleShape(): Shape {
	const s = new Shape();
	glowing(
		s,
		'red',
		[0.0011, -0.006, 0],
		[0.0004, 0.032, 0],
		[-0.0004, 0.032, 0],
		[-0.0011, -0.006, 0]
	);
	s.of('plastic').egg([0, 0, -0.0005], [0.005, 0.005, 0.0015], 12, 5);
	return s;
}
