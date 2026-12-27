// Trousers, shorts, tights and bare legs. The shoes under them are made in shoes.ts.
import { B } from '../motion/bones';
import { type FoldName, heightAt } from '../look/folds';
import { type Fine, LEG_MARK, MARKS, PAINT, TRUNK_MARK } from './paint';
import { type Hold, type Ring, Shape, type V3 } from './shape';
import { legOf, type Sex, trunkOf } from './grow/anatomy';
import { Field, soft } from './grow/field';
import { legHold, seatHold, skirtHold, trouserHold } from './grow/holds';
import { heights, hem, noise, ridge, type Wrap, wrap } from './grow/wrap';
import { between } from '../random';
import { isMeasured, measuredLeg } from '../measured';
import { measuredSeat, measuredSkirt, measuredTrouser } from '../measured/cloth-legs';
import { shoes } from './shoes';
import { trunkField, wholeField } from './trunk';

export type Legwear = 'trousers' | 'cropped' | 'shorts' | 'skirt' | 'tights' | 'bare';
/** Trousers are cut in three ways: straight, close to the leg, and wide from the hip down. */
export type Fit = '' | 'slim' | 'wide';

const ROWS = [
	...[0.07, 0.1, 0.135, 0.175, 0.25, 0.35, 0.425, 0.465, 0.505, 0.55, 0.65],
	...[0.75, 0.81, 0.86]
];
const FEWER = [0.11, 0.36, 0.485, 0.55, 0.7, 0.83];
const FEWEST = [0.28, 0.5];
const legField = (sex: Sex) => new Field([...legOf(sex), ...trunkOf(sex).slice(0, 6)]);

export type Cloth = {
	/** Whether a skirt hides the thigh. */
	under?: boolean;
	from: number;
	to?: number;
	ease: number;
	/** Metres it may come in per metre downwards; below 0 it swings out. */
	hang: number;
	/** Share of the fold map its points follow. */
	folds: number;
	paint: number;
	/** Metres more room at the hem than at the knee. */
	flare?: number;
};

/** On the shoe a long leg lies in two or three rolls, deeper in front. */
export const roll = (round: number, y: number, seed: number) =>
	0.005 *
	soft(0.17, 0.11, y) *
	(0.75 + 0.35 * Math.cos(round)) *
	Math.sin(((y + 0.007 * Math.sin(round * 1.5 + seed)) * Math.PI * 2) / 0.056);

/** Over the hip bone trousers lie tight, or they come through the shirt when the hips sway. */
const tight = (y: number, front: number) =>
	0.0045 * soft(0.3, 0.75, 4 * front * (1 - front)) * soft(0.82, 0.88, y);

/** How trousers, or without ease the skin itself, lie around a leg. */
export function legWrap(right: boolean, c: Cloth, fine: Fine, sex: Sex): Wrap {
	const close = fine === 'closest';
	const side = right ? 1 : -1;
	const map: FoldName = right ? 'legA' : 'legB';
	// The hem of long trousers rests on the instep in front and hangs lower behind the heel.
	const rests = c.from < 0.05 ? 0.044 : 0;
	return {
		field: legField(sex),
		whole: wholeField(sex),
		rows: heights(close ? ROWS : fine ? FEWER : FEWEST, c.from, c.to ?? 0.9),
		sides: close ? 15 : fine ? 7 : 5,
		axis: (y) => [side * 0.09, 0.01 * soft(0.3, 0.08, y)],
		tilt: (y, front) => rests * soft(0.2, c.from, y) * soft(0.45, 0.95, front),
		ease: (y, front) =>
			between(c.ease, Math.min(c.ease * 0.3, 0.0025), soft(0.66, 0.86, y)) +
			(c.flare ?? 0) * soft(0.62, 0.1, y) -
			(c.ease < 0.002 ? 0 : 0.014 * soft(0.855, 0.9, y) + tight(y, front)) -
			// Under a skirt a leg is thinner than it is, so that no step can push it through.
			(c.under ? 0.024 * soft(0.55, 0.66, y) : 0) +
			(rests ? 0.012 * soft(0.16, 0.06, y) * soft(0.4, 0.9, front) : 0),
		...(c.hang < 1 && { hang: () => c.hang }),
		...(close &&
			c.folds && {
				mapped: true,
				// Nothing pushes out where a shirt hangs over it.
				fold: (round, y) =>
					(c.folds * heightAt(map, round * side, y) + (rests ? roll(round, y, side * 7) : 0)) *
					soft(0.87, 0.78, y)
			}),
		// The legs do not grow into each other.
		most: (_y, way) => (way[0] * side < -0.05 ? Math.min(0.087 / -(way[0] * side), 0.13) : 0.16),
		hold: c.ease < 0.002 ? legHold : trouserHold,
		// Where the seat takes over both are lit as one.
		melts: 0.775
	};
}

function leg(s: Shape, right: boolean, c: Cloth, fine: Fine, sex: Sex, fit: Fit = ''): void {
	if (isMeasured()) {
		measuredTrouser(s, right, c, fine, sex, fit);
		return;
	}
	const rings = wrap(legWrap(right, c, fine, sex));
	s.with(c.paint);
	if (c.ease < 0.002 || !fine) s.loft(rings);
	else
		s.loft([
			...hem(rings[0]!, 0.004, 0.03, true)
				.slice(fine === true ? 1 : 0)
				.reverse(),
			...rings
		]);
}

function seat(s: Shape, ease: number, fine: Fine, sex: Sex): void {
	if (isMeasured()) {
		measuredSeat(s, fine, sex);
		return;
	}
	const close = fine === 'closest';
	const rings = wrap({
		field: legField(sex),
		whole: wholeField(sex),
		rows: heights(close ? [0.845, 0.88, 0.93, 0.98] : fine ? [0.9] : [], 0.81, 1.02),
		sides: close ? 24 : fine ? 12 : 7,
		axis: () => [0, 0.008],
		// Its lower edge goes under the cloth of the legs, and theirs under it, so no ledge shows.
		ease: (y, front) =>
			ease * (0.7 - 0.5 * soft(0.85, 0.96, y)) - 0.012 * soft(0.84, 0.81, y) - tight(y, front),
		most: () => 0.24,
		hold: seatHold,
		melts: 0.7
	});
	const low = rings[0]!;
	const crotch: Ring = {
		// Nearly flat, or its folds show as dark teeth between the legs.
		points: low.points.map((): V3 => [0, 0.806, 0.01]),
		normals: low.points.map((): V3 => [0, -1, 0]),
		holds: low.points.map((): Hold => [B.hips, 0, 0]),
		shades: low.points.map(() => 0.42)
	};
	s.with(PAINT.bottom).loft([
		crotch,
		...rings,
		...(close ? [hem(rings[rings.length - 1]!, 0.01, 0.01, false)[0]!] : [])
	]);
}

/** A skirt from the waist to above the knee: it hangs from the hips in soft flutes. */
function skirt(s: Shape, fine: Fine): void {
	if (isMeasured()) {
		measuredSkirt(s, fine);
		return;
	}
	const close = fine === 'closest';
	const low = 0.56;
	const rows = [0.62, 0.7, 0.78, 0.85, 0.91, 0.97];
	const rings = wrap({
		field: trunkField('woman'),
		whole: wholeField('woman'),
		rows: heights(rows, low, 1.03, close ? 1 : fine ? 2 : 4),
		sides: close ? 38 : fine ? 18 : 8,
		axis: () => [0, 0.006],
		// It stays under the hem of the shirt.
		ease: (y) => 0.001 + 0.016 * soft(0.88, 0.8, y),
		hang: (y) => (y < 0.86 ? -0.17 : 0.3),
		...(fine && {
			fold: (round: number, y: number) =>
				soft(0.86, low, y) *
				(0.02 * Math.sin(round * 7 + 2 * noise(round + 3, y * 2)) + 0.012 * ridge(round * 2, y))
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

type Cut = Omit<Cloth, 'paint'>;
/** Shorts end above the knee, a woman's higher; cropped trousers show the ankle. */
export const CLOTHS: Record<'trousers' | 'cropped' | 'shorts', Record<Sex, Cut>> = {
	trousers: {
		man: { from: 0.045, ease: 0.0095, hang: 0.085, folds: 0.8, flare: 0.004 },
		woman: { from: 0.045, ease: 0.006, hang: 0.105, folds: 0.7 }
	},
	cropped: {
		man: { from: 0.17, ease: 0.012, hang: 0.03, folds: 0.8 },
		woman: { from: 0.165, ease: 0.005, hang: 0.13, folds: 0.6 }
	},
	shorts: {
		man: { from: 0.52, ease: 0.012, hang: 0.0, folds: 0.7, flare: 0.008 },
		woman: { from: 0.69, ease: 0.012, hang: 0.0, folds: 0.6 }
	}
};
/** What the cut changes: jeans that follow the calf, and cloth that falls straight from the hip. */
const FITS: Record<Exclude<Fit, ''>, Record<Sex, Cut>> = {
	slim: {
		man: { from: 0.06, ease: 0.0065, hang: 0.11, folds: 0.75 },
		woman: { from: 0.075, ease: 0.0035, hang: 0.3, folds: 0.55 }
	},
	wide: {
		man: { from: 0.045, ease: 0.014, hang: 0.015, folds: 0.9, flare: 0.005 },
		woman: { from: 0.045, ease: 0.0085, hang: 0.0, folds: 0.9, flare: 0.007 }
	}
};

export function legsOf(wear: Legwear, fine: Fine, sex: Sex = 'man', fit: Fit = ''): Shape {
	const s = new Shape();
	const skin = wear === 'tights' ? PAINT.bottom : PAINT.skin;
	const cloth =
		wear === 'trousers' && fit
			? FITS[fit][sex]
			: wear === 'trousers' || wear === 'cropped' || wear === 'shorts'
				? CLOTHS[wear][sex]
				: null;
	for (const right of [false, true]) {
		// Slim jeans end at the ankle, and a hand's breadth of it shows in a step, but not from afar.
		if (wear !== 'trousers' || (fit === 'slim' && fine)) {
			const bare = { from: 0.06, ease: 0, hang: 9, folds: 0, paint: skin, under: !cloth };
			const short = wear === 'cropped' ? { to: 0.31 } : wear === 'trousers' ? { to: 0.2 } : {};
			s.marked(wear === 'tights' ? LEG_MARK.tights / MARKS : 0);
			// The shoe hides the foot; above the hem there is no skin at all.
			if (isMeasured() && wear !== 'tights') {
				const to = Math.min('to' in short ? short.to! : 1, (cloth?.from ?? 1) + 0.05);
				measuredLeg(s, { kind: sex, right, fine }, 0.06, to);
			} else leg(s, right, { ...bare, ...short }, fine, sex);
			s.marked(0);
		}
		if (!cloth) continue;
		s.marked(fit ? LEG_MARK[fit] / MARKS : 0);
		leg(s, right, { ...cloth, paint: PAINT.bottom }, fine, sex, fit);
		s.marked(0);
	}
	if (cloth) seat(s, sex === 'woman' ? 0.007 : 0.011, fine, sex);
	if (wear === 'skirt') skirt(s, fine);
	shoes(s, fine, sex === 'woman');
	return s;
}
