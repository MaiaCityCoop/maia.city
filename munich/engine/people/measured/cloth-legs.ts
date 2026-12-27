// Trousers, tights and skirts of the measured crowd, cut over the hull of legs and seat. Trousers
// fall from thigh, knee and calf, lie on the shoe in a break, and a narrow leg follows the calf.
import { B } from '../motion/bones';
import { type FoldName, heightAt } from '../look/folds';
import type { Sex } from '../models/grow/anatomy';
import { soft } from '../models/grow/field';
import { legHold, seatHold, skirtHold, trouserHold } from '../models/grow/holds';
import { heights, hem, noise, ridge, wrap } from '../models/grow/wrap';
import { type Cloth, type Fit, roll } from '../models/legs';
import { type Fine, MARKS, PAINT, TRUNK_MARK } from '../models/paint';
import type { Hold, Ring, Shape, V3 } from '../models/shape';
import { body, gradeName, lined, wholeBody } from './cloth';

/** Metres of air on the thigh and at the hem, and how much a leg may come in per metre. */
type Air = { thigh: number; hem: number; hang: number };
const AIR: Record<Fit | 'cropped' | 'shorts', Record<Sex, Air>> = {
	'': {
		man: { thigh: 0.005, hem: 0.006, hang: 0.07 },
		woman: { thigh: 0.002, hem: 0.003, hang: 0.12 }
	},
	slim: {
		man: { thigh: 0.001, hem: 0.0045, hang: 0.17 },
		woman: { thigh: -0.001, hem: 0.0035, hang: 0.4 }
	},
	wide: {
		man: { thigh: 0.009, hem: 0.012, hang: 0.03 },
		woman: { thigh: 0.005, hem: 0.014, hang: 0.0 }
	},
	cropped: {
		man: { thigh: 0.006, hem: 0.006, hang: 0.06 },
		woman: { thigh: 0.003, hem: 0.004, hang: 0.12 }
	},
	shorts: {
		man: { thigh: 0.009, hem: 0.014, hang: 0.02 },
		woman: { thigh: 0.007, hem: 0.012, hang: 0.0 }
	}
};
const TIGHT: Air = { thigh: -0.0025, hem: -0.0025, hang: 9 };
const ROWS = {
	closest: [...[0.07, 0.1, 0.135, 0.175, 0.25, 0.33, 0.41, 0.46, 0.51, 0.58, 0.66, 0.74, 0.825]],
	fine: [0.11, 0.33, 0.49, 0.64, 0.82],
	// The bend of the hip needs a row more than the calf does, or a thigh sits down flat.
	plain: [0.5, 0.825]
};
const SEAT = { seat: true, legs: true } as const;
/** Below 0.78 a leg is one alone, above it the seat takes over and both are one skin. */
const legsOnly = { legs: true } as const;

/** The upper end of a leg moves as the seat over it does, or it would come out in a step. */
function underSeat(p: V3): Hold {
	if (p[1] < 0.77) return trouserHold(p);
	const [hips, thigh, share] = seatHold(p);
	return [thigh, hips, (1 - share) * soft(0.77, 0.84, p[1])];
}

export function measuredTrouser(
	s: Shape,
	right: boolean,
	c: Cloth,
	fine: Fine,
	sex: Sex,
	fit: Fit
): void {
	const isTight = c.ease < 0.002;
	const cut = c.from > 0.5 ? 'shorts' : c.from > 0.1 ? 'cropped' : fit;
	const air = isTight ? TIGHT : AIR[cut][sex];
	const close = fine === 'closest';
	const side = right ? 1 : -1;
	const map: FoldName = right ? 'legA' : 'legB';
	const rests = c.from < 0.05 ? 0.036 : 0;
	const rings = wrap({
		field: body(sex, isTight ? legsOnly : SEAT),
		whole: wholeBody(sex),
		rows: heights(ROWS[gradeName(fine)], c.from, c.to ?? 0.9),
		sides: close ? 16 : fine ? 8 : 5,
		axis: (y) => [side * 0.09, 0.004 + 0.008 * soft(0.3, 0.08, y)],
		tilt: (y, front) => rests * soft(0.2, c.from, y) * soft(0.45, 0.95, front),
		ease: (y, front) =>
			air.hem +
			(air.thigh - air.hem) * soft(0.2, 0.6, y) -
			// Over hip and belly it lies close, or it comes through what hangs over it.
			(isTight ? 0 : (air.thigh + 0.001) * soft(0.72, 0.84, y)) -
			// The seat lies over its upper end, a skirt over a leg in tights.
			(isTight ? 0 : 0.012 * soft(0.855, 0.9, y)) -
			(c.under ? 0.02 * soft(0.55, 0.66, y) : 0) +
			(rests ? 0.012 * soft(0.16, 0.06, y) * soft(0.4, 0.9, front) : 0) +
			// Behind it falls over the heel of the shoe.
			(isTight ? 0 : 0.012 * soft(0.13, 0.05, y) * soft(0.6, 0.2, front)) +
			// Few corners round a leg cut into it, and the seat has to cover its upper end.
			(close || isTight ? 0 : (fine ? 0.003 : 0.008) - (fine ? 0.01 : 0.03) * soft(0.82, 0.885, y)),
		...(!isTight && { hang: () => air.hang, taut: 0.5 }),
		...(close &&
			c.folds && {
				mapped: true,
				fold: (round: number, y: number) =>
					(c.folds * heightAt(map, round * side, y) + (rests ? roll(round, y, side * 7) : 0)) *
					soft(0.87, 0.78, y)
			}),
		most: (y, way) =>
			way[0] * side < -0.05
				? Math.min((0.0885 - 0.009 * soft(0.78, 0.6, y)) / -(way[0] * side), 0.14)
				: 0.17,
		hold: isTight ? legHold : underSeat,
		melts: 0.775
	});
	s.with(c.paint).loft(isTight ? rings : lined(rings, fine, 0.004));
}

/** The seat from the crotch to the waist: it lies over the upper ends of both legs. */
export function measuredSeat(s: Shape, fine: Fine, sex: Sex): void {
	const close = fine === 'closest';
	const rings = wrap({
		field: body(sex, SEAT),
		whole: wholeBody(sex),
		rows: heights(close ? [0.845, 0.88, 0.93, 0.98] : fine ? [0.87, 0.94] : [0.9], 0.815, 1.02),
		sides: close ? 24 : fine ? 14 : 8,
		axis: () => [0, 0.008],
		ease: (y) =>
			0.0015 -
			0.002 * soft(0.9, 0.99, y) -
			(close ? 0.012 : fine ? 0.004 : 0.008) * soft(0.865, 0.815, y) +
			(close ? 0 : fine ? 0.002 : 0.003) * soft(1.0, 0.9, y),
		most: () => 0.26,
		taut: 0.35,
		hold: seatHold,
		melts: 0.7
	});
	const low = rings[0]!;
	const crotch: Ring = {
		// Nearly flat, or its folds show as dark teeth between the legs.
		points: low.points.map((): V3 => [0, 0.811, 0.012]),
		normals: low.points.map((): V3 => [0, -1, 0]),
		holds: low.points.map((): Hold => [B.hips, 0, 0]),
		shades: low.points.map(() => 0.42)
	};
	const top = rings[rings.length - 1]!;
	s.with(PAINT.bottom).loft([
		crotch,
		...rings,
		...(close ? [hem(top, 0.01, 0.01, false)[0]!] : [])
	]);
}

/** A skirt from the waist to above the knee: it hangs from the hips in soft flutes. */
export function measuredSkirt(s: Shape, fine: Fine): void {
	const close = fine === 'closest';
	const low = 0.56;
	const rings = wrap({
		field: body('woman', { trunk: true }),
		whole: wholeBody('woman'),
		rows: heights([0.62, 0.7, 0.78, 0.85, 0.91, 0.97], low, 1.03, close ? 1 : fine ? 2 : 4),
		sides: close ? 38 : fine ? 18 : 8,
		axis: () => [0, 0.006],
		// It stays under the hem of the shirt.
		ease: (y) => -0.001 + 0.012 * soft(0.88, 0.8, y),
		hang: (y) => (y < 0.86 ? -0.1 : 0.3),
		...(fine && {
			fold: (round: number, y: number) =>
				soft(0.86, low, y) *
				(0.018 * Math.sin(round * 7 + 2 * noise(round + 3, y * 2)) + 0.012 * ridge(round * 2, y))
		}),
		most: () => 0.33,
		hold: skirtHold,
		melts: 1.35
	});
	const last = rings[rings.length - 1]!;
	s.with(PAINT.bottom).marked((TRUNK_MARK.trunk + TRUNK_MARK.woman) / MARKS);
	const under = hem(rings[0]!, 0.004, 0.05, true, 0.15).reverse();
	s.loft(fine ? [...under, ...rings, hem(last, 0.01, 0.01, false)[0]!] : [under[0]!, ...rings]);
	s.marked(0);
}
