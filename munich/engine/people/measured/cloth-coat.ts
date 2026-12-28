// The long coat of the measured crowd as a tailor cuts it: padded over the shoulders, drawn in at
// the waist and the small of the back, falling from blades, chest and hips in folds that open to
// the hem, and slit behind, so that a step has room. Without that it is a sack with sleeves.
import type { Sex } from '../models/grow/anatomy';
import { soft } from '../models/grow/field';
import { heights } from '../models/grow/wrap';
import type { Fine } from '../models/paint';
import { type Hold, type Ring, type Shape, unit, type V3 } from '../models/shape';
import { type Fold, pressed, standing } from './cloth-press';

/**
 * Metres it may come in per metre from chest to waist, how much it widens per metre below, and the
 * air it has over the seat in the grades with few rows, which run straight past what is round there.
 */
type Tailored = { hang: number; swing: number; air: { fine: number; plain: number } };
export const COAT: Record<Sex, Tailored> = {
	man: { hang: 0.1, swing: -0.11, air: { fine: 0.012, plain: 0.028 } },
	woman: { hang: 0.17, swing: -0.15, air: { fine: 0.005, plain: 0.008 } }
};
/** Where the slit behind begins; a row of the coat lies there in every grade that has one. */
const VENT = 0.82;
const BELOW = {
	closest: [0.61, 0.68, 0.75, VENT, 0.9, 0.98, 1.07, 1.14],
	fine: [0.68, VENT]
};
/**
 * From some metres off one row makes the waist. A mans lies above 0.97, where cloth still comes in,
 * or all of it would swing out from the chest on and hide his hands; a womans over her hips.
 */
const WAIST: Record<Sex, number> = { man: 0.972, woman: 0.95 };

/** Heights of its rows: below the chest its own, above it those every top has. */
export function coatRows(rows: readonly number[], fine: Fine, sex: Sex): readonly number[] {
	if (!fine) return rows;
	const below = fine === 'closest' ? BELOW.closest : [...BELOW.fine, WAIST[sex]];
	const own = heights(below, rows[0]!, 1.18);
	return [...own.slice(0, -1), ...rows.filter((y) => y > 1.18)];
}

/**
 * Right and left never fall alike. Places are turns from the front, 0.5 is behind. They are as wide
 * as wool folds, a hand from back to back, and so each has corners on its flanks to catch the light.
 */
const FALLS: readonly Fold[] = [
	// From the points of both shoulder blades.
	{ from: [0.42, 1.27], to: [0.395, 0.54], wide: [0.035, 0.058], high: 0.025, falls: true },
	{ from: [0.59, 1.22], to: [0.61, 0.54], wide: [0.035, 0.054], high: 0.028, falls: true },
	// From the hips, where it is widest.
	{ from: [0.27, 1.02], to: [0.282, 0.54], wide: [0.035, 0.06], high: 0.027, falls: true },
	{ from: [0.745, 0.99], to: [0.738, 0.54], wide: [0.035, 0.064], high: 0.024, falls: true },
	// From the waist, beside the buttons; low, for hands and a lap come here when one sits.
	{ from: [0.125, 1.1], to: [0.15, 0.54], wide: [0.03, 0.055], high: 0.011, falls: true },
	{ from: [0.89, 1.05], to: [0.866, 0.54], wide: [0.03, 0.06], high: 0.013, falls: true }
];
/** Metres around it where its folds are, to measure how wide they are. */
const GIRTH = 1.12;
/** It widens at the sides and behind. In front it hangs straight, or it would stand off a lap. */
const straight = (turn: number, y: number) =>
	soft(0.3, 0.05, Math.min(turn, 1 - turn)) * soft(0.98, 0.54, y);
/** A womans has more cloth below its waist. No valley goes deep enough to meet what is under it. */
export const coatPressed = (rings: readonly Ring[], sex: Sex): Ring[] => {
	const [much, front] = sex === 'man' ? [1, 0.022] : [1.05, 0.04];
	return pressed(rings, GIRTH, (at, y) => {
		const turn = (at + 1) % 1;
		return Math.max(standing(FALLS, GIRTH, turn, y) * much, -0.01) - front * straight(turn, y);
	});
};

/** What one half of the back does at the slit: it goes under or over the other by so much. */
type Half = { side: 1 | -1; over: number };
const RIGHT: Half = { side: 1, over: -0.004 };
const LEFT: Half = { side: -1, over: 0.004 };

/** The edge of one half at a row: across the middle, in or out, and more on its own leg's side. */
function edgeOf(ring: Ring, { side, over }: Half, deep: number) {
	const [p, n, hold] = [ring.points[0]!, ring.normals![0]!, ring.holds![0]!];
	// It laps over by three centimetres, a little less at the hem, where it swings.
	const lap = side * 0.017 * soft(0, 0.25, deep) * (1 - 0.35 * deep);
	const much = soft(0, 0.3, deep);
	return {
		point: [p[0] - lap, p[1], p[2] + over * much] as V3,
		normal: unit([n[0] + side * 0.12 * much, n[1], n[2]]),
		hold: [hold[0], hold[1], hold[2] + side * 0.15 * deep] as Hold,
		// Under the other half it is dark, and its shade is the line one sees.
		shade: ring.shades![0]! * (side > 0 ? 1 - 0.5 * much : 1)
	};
}

/**
 * Sews rings of a coat together, from the lining of its hem up: closed above the slit, and below it
 * open behind, where the left half lies over the right one. Every ring begins in the middle of the back.
 */
export function coatInto(s: Shape, rings: Ring[], low: number): void {
	const top = rings.findIndex(({ points }) => points[0]![1] > VENT - 0.004);
	const open = rings.slice(0, top + 1).map((ring): Ring => {
		const deep = Math.min(Math.max((VENT - ring.points[0]![1]) / (VENT - low), 0), 1);
		const [a, b] = [edgeOf(ring, RIGHT, deep), edgeOf(ring, LEFT, deep)];
		const ends = <T>(list: readonly T[], from: T, to: T) => [from, ...list.slice(1), to];
		return {
			points: ends(ring.points, a.point, b.point),
			normals: ends(ring.normals!, a.normal, b.normal),
			holds: ends(ring.holds!, a.hold, b.hold),
			shades: ends(ring.shades!, a.shade, b.shade)
		};
	});
	s.loft(open, false).loft(rings.slice(top));
}
