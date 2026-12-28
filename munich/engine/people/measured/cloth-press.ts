// Folds in the points of a cloth and not only in its light. A fold begins where something holds the
// cloth, a shoulder blade, a button, the crook of a knee, and runs from there: either it dies out
// where the cloth is smooth again, or it falls and opens all the way to the hem.
import { rounds } from '../models/grow/wrap';
import { type Ring, unit, type V3 } from '../models/shape';

/** Turns from the front (0.25 is a right side, 0.5 behind) and metres above the ground. */
type Place = readonly [turn: number, y: number];
export type Fold = {
	from: Place;
	to: Place;
	/** Metres from its ridge to its edge where it begins and where it ends, and how high it is. */
	wide: readonly [number, number];
	high: number;
	/** It opens to its end and goes on there, instead of dying out. */
	falls?: boolean;
};

/** Across a fold: a round back, and beside it the narrower valley it was pushed out of. */
const across = (v: number) =>
	Math.exp(-v * v) - 0.5 * Math.exp(-(((Math.abs(v) - 1.55) / 0.6) ** 2));

/** Metres all folds together stand out at a place of a cloth so many metres around. */
export function standing(folds: readonly Fold[], girth: number, turn: number, y: number): number {
	let sum = 0;
	for (const { from, to, wide, high, falls } of folds) {
		const [dx, dy] = [(to[0] - from[0]) * girth, to[1] - from[1]];
		const long = dx * dx + dy * dy;
		// The nearer way round the body.
		const x = ((((turn - from[0]) % 1) + 1.5) % 1) - 0.5;
		const t = (x * girth * dx + (y - from[1]) * dy) / long;
		if (t <= 0 || (t >= 1 && !falls)) continue;
		const off = (x * girth * dy - (y - from[1]) * dx) / Math.sqrt(long);
		const s = Math.min(t, 1);
		const much = falls ? s ** 1.4 : Math.min(s / 0.14, 1) * (1 - s) ** 0.75;
		sum += high * much * across(off / (wide[0] + (wide[1] - wide[0]) * s));
	}
	return sum;
}

/** Between two corners the light runs straight and misses the steepest place, so it leans more. */
const LEAN = 1.45;
/**
 * Pushes rings of a cloth in and out. Its light leans by the slope of the push itself: taken from
 * the corners it would be lost, since they lie nearly as far apart as a fold is wide.
 */
export function pressed(
	rings: readonly Ring[],
	girth: number,
	by: (turn: number, y: number) => number
): Ring[] {
	const turns = rounds(rings[0]!.points.length).map((a) => a / Math.PI / 2);
	const step = 0.004;
	const push = (p: V3, n: V3, turn: number) => {
		const flat = Math.hypot(n[0], n[2]) || 1;
		const out = [n[0] / flat, n[2] / flat] as const;
		const d = by(turn, p[1]);
		const aside =
			(LEAN * (by(turn + step / girth, p[1]) - by(turn - step / girth, p[1]))) / (2 * step);
		const up = (LEAN * (by(turn, p[1] + step) - by(turn, p[1] - step))) / (2 * step);
		return {
			point: [p[0] + out[0] * d, p[1], p[2] + out[1] * d] as V3,
			normal: unit([n[0] + out[1] * aside, n[1] - up, n[2] - out[0] * aside]),
			// A valley sees less of the sky than the back beside it.
			shade: 1 + Math.min(Math.max(d / 0.01, -1), 0) * 0.35
		};
	};
	return rings.map((ring) => {
		const all = ring.points.map((p, i) => push(p, ring.normals![i]!, turns[i]!));
		return {
			...ring,
			points: all.map(({ point }) => point),
			normals: all.map(({ normal }) => normal),
			shades: ring.shades!.map((shade, i) => shade * all[i]!.shade)
		};
	});
}
