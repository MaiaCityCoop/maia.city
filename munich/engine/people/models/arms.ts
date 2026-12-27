// Sleeves, bare arms and hands. A sleeve grows out of the same field as the shoulder of what it
// belongs to, so there is no seam to be seen but the one the shader sews.
import { type FoldName, heightAt } from '../look/folds';
import { B } from '../motion/bones';
import { between } from '../random';
import { HAND_OF_WOMAN } from './border';
import { apart, armOf, type Sex, trunkOf } from './grow/anatomy';
import { Field, soft } from './grow/field';
import { armHold } from './grow/holds';
import { heights, hem, type Wrap, wrap } from './grow/wrap';
import { isMeasured, measuredArm } from '../measured';
import { bareArm, CUTS, lined, sleeveRings } from '../measured/cloth';
import { hand } from './hand';
import { type Fine, MARKS, PAINT, SLEEVE_MARK } from './paint';
import { type Hold, type Ring, Shape, type V3 } from './shape';
import { joined, wholeField } from './trunk';

export type Sleeve = {
	/** Metres off the shoulder. */
	top: number;
	from: number;
	ease: number;
	hang: number;
	/** Share of the fold map its points follow. */
	folds: number;
	to?: number;
	/** Metres the hem of a short sleeve stands off the arm. */
	flare?: number;
	/** Height above which a bare arm is hidden in a sleeve, and thinner than it is. */
	under?: number;
};
/** The middle of a hanging right arm: x and z by height. */
export const ARM_AXIS = (y: number): readonly [number, number] => [
	y > 1.15 ? 0.183 + (1.43 - y) * 0.028 : 0.191 + (1.15 - y) * 0.012,
	0.013 - 0.05 * Math.max(1.12 - y, 0)
];
export const SLEEVES: Record<'long' | 'thick' | 'short', Record<Sex, Sleeve>> = {
	long: {
		man: { top: 0.004, from: 0.89, ease: 0.0105, hang: 0.075, folds: 0.7 },
		woman: { top: 0.004, from: 0.895, ease: 0.0075, hang: 0.09, folds: 0.6 }
	},
	thick: {
		man: { top: 0.009, from: 0.88, ease: 0.021, hang: 0.055, folds: 0.6 },
		woman: { top: 0.009, from: 0.885, ease: 0.018, hang: 0.065, folds: 0.6 }
	},
	short: {
		man: { top: 0.003, from: 1.235, ease: 0.011, hang: 0.03, folds: 0.4, flare: 0.003 },
		woman: { top: 0.003, from: 1.29, ease: 0.007, hang: 0.04, folds: 0.3, flare: 0.002 }
	}
};
const ROWS = [0.92, 0.965, 1.015, 1.07, 1.115, 1.15, 1.19, 1.255, 1.32, 1.355, 1.385, 1.408, 1.42];
const FEWER = [1.0, 1.125, 1.2, 1.3, 1.402];
const FEWEST = [1.11];
const armField = (sex: Sex) =>
	new Field([
		...trunkOf(sex).map((l) => ({ ...l, away: (y: number) => (l.away?.(y) ?? 0) + apart(y) })),
		...armOf(sex)
	]);

/** How a sleeve, or without ease the skin itself, lies around an arm. */
export function sleeveWrap(right: boolean, c: Sleeve, fine: Fine, sex: Sex): Wrap {
	const close = fine === 'closest';
	const side = right ? 1 : -1;
	const map: FoldName = right ? 'sleeveA' : 'sleeveB';
	return {
		field: armField(sex),
		whole: wholeField(sex),
		rows: heights(
			close ? ROWS : fine ? FEWER : FEWEST,
			c.from,
			c.to ?? (close ? 1.429 : fine ? 1.424 : 1.405)
		),
		sides: close ? 13 : fine ? 7 : 5,
		axis: (y) => {
			const [x, z] = ARM_AXIS(y);
			return [side * x, z];
		},
		ease: (y, _, way) =>
			between(c.ease, c.top + 0.002, soft(1.26, 1.39, y)) -
			// Towards the chest it goes under the cloth there, so the seam runs down over the shoulder.
			// With few points around it that would leave holes.
			(close ? 0.016 : 0) * soft(0.15, 0.6, -way[0] * side) * soft(1.33, 1.375, y) -
			0.03 * soft(1.418, 1.436, y) +
			(c.flare ?? 0) * soft(c.from + 0.05, c.from, y) -
			(c.under ? 0.012 * soft(c.under, c.under + 0.03, y) : 0) -
			// A bare shoulder lies well under the edge of the shirt.
			(c.top ? 0 : 0.013 * soft(1.36, 1.405, y)),
		// It comes in towards the cuff, or it would end in a trumpet.
		...(c.hang < 1 && { hang: (y) => (y > 1.36 ? 9 : c.hang + 0.3 * soft(1.12, 0.96, y)) }),
		...(close &&
			c.folds && {
				mapped: true,
				fold: (round, y) => c.folds * heightAt(map, round * side, y) * soft(1.4, 1.34, y)
			}),
		most: (y, way) => (way[0] * side < 0.2 ? 0.062 : 0.09) + c.ease * (y > 1.4 ? 0.3 : 1),
		hold: armHold,
		skin: joined(sex),
		melts: 1.33
	};
}

/**
 * With few points around it a sleeve and the shoulder of a shirt never quite meet: its upper end is
 * drawn in under the cloth of the shoulder, so that nobody looks into it from above.
 */
function drawnIn(ring: Ring, right: boolean, much: number): Ring {
	const to: V3 = [right ? 0.15 : -0.15, 1.436, 0.015];
	const points = ring.points.map((p) => p.map((v, k) => v + (to[k]! - v) * much) as unknown as V3);
	// What lies under the shoulder of the shirt stays there when the arm swings.
	return {
		...ring,
		points,
		holds: points.map((): Hold => [right ? B.upperR : B.upperL, B.chest, 1])
	};
}

function sleeve(s: Shape, right: boolean, c: Sleeve, paint: number, fine: Fine, sex: Sex): void {
	if (isMeasured()) {
		const cut = c.from > 1.2 ? 'short' : c.top > 0.006 ? 'thick' : 'long';
		s.with(paint).loft(lined(sleeveRings(sex, sex, right, CUTS[cut][sex], fine), fine));
		return;
	}
	const rings = wrap(sleeveWrap(right, c, fine, sex));
	const last = rings.length - 1;
	if (fine === true && !c.under) rings[last] = drawnIn(rings[last]!, right, 0.35);
	if (!fine && !c.under) rings.push(drawnIn(rings[last]!, right, 1));
	s.with(paint);
	// Across a street nobody looks into a sleeve.
	if (!c.ease || !fine) s.loft(rings);
	else
		s.loft([
			// Between few rows the outside runs straight, so the lining keeps further off it.
			...hem(rings[0]!, fine === true ? 0.008 : 0.004, fine === true ? 0.022 : 0.035, true)
				.slice(fine === true ? 1 : 0)
				.reverse(),
			...rings
		]);
}

/** The measured hand for the distance; its wrist is cut out of long triangles that reach the elbow. */
function plainHand(s: Shape, right: boolean, sex: Sex): void {
	const from = s.corners.length;
	measuredArm(s, { kind: sex, right, fine: false });
	for (let k = from; k < s.corners.length; k++) {
		const corner = s.corners[k]!;
		if (corner.p[1] > 0.9) s.corners[k] = { ...corner, hold: armHold(corner.p) };
	}
}

export type Sleeves = 'long' | 'thick' | 'short' | 'none';
export function armsOf(cut: Sleeves, fine: Fine, sex: Sex = 'man'): Shape {
	const s = new Shape();
	for (const right of [false, true]) {
		const measured = isMeasured() && (cut === 'none' || cut === 'short');
		if (measured) {
			// Bare arm and hand are one skin; it ends under the edge of the shoulder or the sleeve.
			const hem = CUTS[cut][sex].from;
			if (fine)
				measuredArm(s, { kind: sex, right, fine }, hem + (cut === 'none' ? 0.022 : 0.045), hem);
			else {
				plainHand(s, right, sex);
				s.with(PAINT.skin).loft(sleeveRings(sex, sex, right, bareArm(0.93, hem + 0.02), fine));
			}
		} else if (isMeasured() && !fine) plainHand(s, right, sex);
		else hand(s, right, fine, sex === 'woman' ? HAND_OF_WOMAN : 1);
		if (cut === 'none') {
			if (measured) {
				s.with(PAINT.top).loft(lined(sleeveRings(sex, sex, right, CUTS.none[sex], fine), fine));
				continue;
			}
			const whole = { top: 0, from: 0.89, ease: 0, hang: 9, folds: 0 };
			sleeve(s, right, whole, PAINT.skin, fine, sex);
			continue;
		}
		const spec = SLEEVES[cut][sex];
		if (cut === 'short' && !measured) {
			const bare = {
				top: 0,
				from: 0.89,
				ease: 0,
				hang: 9,
				folds: 0,
				to: spec.from + 0.06,
				under: spec.from
			};
			sleeve(s, right, bare, PAINT.skin, fine, sex);
		}
		s.marked(cut === 'long' ? 0 : SLEEVE_MARK[cut] / MARKS);
		sleeve(s, right, spec, PAINT.top, fine, sex);
		s.marked(0);
	}
	return s;
}
