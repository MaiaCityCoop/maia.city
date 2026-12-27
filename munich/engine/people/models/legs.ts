// Trousers, shorts, tights, bare legs, and the shoes under them.
import { B } from '../motion/bones';
import { type Fine, PAINT } from './paint';
import { type Hold, type Ring, Shape, type V3 } from './shape';
import { legOf, type Sex, trunkOf } from './grow/anatomy';
import { Field, soft } from './grow/field';
import { legHold, seatHold } from './grow/holds';
import { heights, hem, noise, ridge, wrap } from './grow/wrap';
import { wholeField } from './trunk';

export type Legwear = 'trousers' | 'shorts' | 'tights' | 'bare';

const ROWS = [
	...[0.075, 0.1, 0.13, 0.17, 0.22, 0.28, 0.34, 0.395, 0.435, 0.468, 0.5, 0.535, 0.58, 0.64],
	...[0.7, 0.755, 0.8, 0.84, 0.88]
];
const legField = (sex: Sex) => new Field([...legOf(sex), ...trunkOf(sex).slice(0, 6)]);

type Cloth = {
	/** Whether a skirt hides the thigh. */
	under?: boolean;
	from: number;
	ease: number;
	hang: number;
	folds: number;
	paint: number;
};

/** Behind the knee, over the shoe and below the seat cloth is pushed together. */
function folds(most: number, right: boolean) {
	const seed = right ? 3.1 : 17.7;
	return (round: number, y: number): number => {
		const knee = 1 - soft(0.03, 0.13, Math.abs(y - 0.5));
		const shoe = 1 - soft(0.05, 0.22, y);
		const seat = soft(0.66, 0.8, y);
		const lean = 1.6 * noise(round * 0.8 + seed, y * 4);
		const across = ridge(round * 0.7 + lean, y * 21 + round * 0.9 + seed) - 0.35;
		const along = ridge(round * 1.1 + seed, y * 2.1) - 0.4;
		return most * (across * (0.25 + 0.6 * knee + 0.9 * shoe + 0.5 * seat) + 0.35 * along);
	};
}

function leg(s: Shape, right: boolean, c: Cloth, fine: Fine, sex: Sex): void {
	const close = fine === 'closest';
	const side = right ? 1 : -1;
	const rings = wrap({
		field: legField(sex),
		whole: wholeField(sex),
		rows: heights(ROWS, c.from, 0.9, close ? 1 : fine ? 2 : 4),
		sides: close ? 18 : fine ? 10 : 6,
		axis: (y) => [side * 0.09, 0.01 * soft(0.3, 0.08, y)],
		// Under a skirt a leg is thinner than it is, so that no step can push it through.
		ease: (y) => c.ease - (c.under ? 0.024 * soft(0.55, 0.66, y) : 0),
		...(c.hang < 1 && { hang: () => c.hang }),
		...(fine && c.folds && { fold: folds(c.folds, right) }),
		// The legs do not grow into each other.
		most: (_y, way) => (way[0] * side < -0.05 ? Math.min(0.087 / -(way[0] * side), 0.13) : 0.16),
		hold: legHold,
		melts: 0.86
	});
	s.with(c.paint);
	if (c.ease < 0.002) s.loft(rings);
	else s.loft([...hem(rings[0]!, 0.004, 0.03, true).reverse(), ...rings]);
}

function seat(s: Shape, ease: number, fine: Fine, sex: Sex): void {
	const close = fine === 'closest';
	const rings = wrap({
		field: legField(sex),
		whole: wholeField(sex),
		rows: heights([0.835, 0.86, 0.89, 0.925, 0.965, 1.0], 0.81, 1.02, close ? 1 : fine ? 2 : 3),
		sides: close ? 28 : fine ? 16 : 8,
		axis: () => [0, 0.008],
		ease: (y) => ease * (1 - 0.75 * soft(0.9, 0.98, y)),
		most: () => 0.24,
		hold: seatHold,
		melts: 0.7
	});
	const low = rings[0]!;
	const crotch: Ring = {
		points: low.points.map((): V3 => [0, 0.79, 0.01]),
		normals: low.points.map((): V3 => [0, -1, 0]),
		holds: low.points.map((): Hold => [B.hips, 0, 0]),
		shades: low.points.map(() => 0.2)
	};
	s.with(PAINT.bottom).loft([
		crotch,
		...rings,
		hem(rings[rings.length - 1]!, 0.01, 0.01, false)[0]!
	]);
}

export function legsOf(wear: Legwear, fine: Fine, sex: Sex = 'man'): Shape {
	const s = new Shape();
	const [cloth, skin] = [PAINT.bottom, wear === 'tights' ? PAINT.bottom : PAINT.skin];
	const slim = sex === 'woman';
	for (const right of [false, true]) {
		if (wear === 'trousers')
			leg(
				s,
				right,
				{
					from: 0.045,
					ease: slim ? 0.006 : 0.011,
					hang: slim ? 0.085 : 0.05,
					folds: 0.009,
					paint: cloth
				},
				fine,
				sex
			);
		else {
			leg(
				s,
				right,
				{ from: 0.06, ease: 0, hang: 9, folds: 0, paint: skin, under: wear !== 'shorts' },
				fine,
				sex
			);
			if (wear === 'shorts')
				leg(
					s,
					right,
					{ from: slim ? 0.66 : 0.52, ease: 0.014, hang: 0.0, folds: 0.009, paint: cloth },
					fine,
					sex
				);
		}
	}
	if (wear === 'trousers' || wear === 'shorts') seat(s, slim ? 0.007 : 0.012, fine, sex);
	shoes(s, fine, slim);
	return s;
}

/** z, half width, top of the upper, height of the sole's edge. Heel first. */
const SHOE: readonly (readonly [number, number, number, number])[] = [
	[0.08, 0.016, 0.06, 0.012],
	[0.072, 0.03, 0.082, 0.004],
	[0.045, 0.037, 0.1, 0.002],
	[0.0, 0.0375, 0.108, 0.002],
	[-0.04, 0.0395, 0.098, 0.003],
	[-0.075, 0.043, 0.079, 0.003],
	[-0.11, 0.0465, 0.063, 0.002],
	[-0.142, 0.045, 0.054, 0.003],
	[-0.168, 0.037, 0.046, 0.007],
	[-0.186, 0.024, 0.036, 0.013],
	[-0.194, 0.01, 0.027, 0.018]
];

/** A sole that stands out a little, an upper that rounds over the foot, an opening at the ankle. */
function shoes(s: Shape, fine: Fine, small: boolean): void {
	const sides = fine === 'closest' ? 13 : fine ? 9 : 6;
	const k = small ? 0.92 : 1;
	for (const right of [false, true]) {
		s.with(PAINT.shoe, [right ? B.footR : B.footL, 0, 0]);
		const list = fine ? SHOE : [1, 3, 6, 8, 10].map((i) => SHOE[i]!);
		const rings = list.map(([z, w, top, sole]): Ring => {
			const x = right ? 0.092 - z * 0.08 : -0.092 + z * 0.08;
			// Round from the sole's one edge over the top to the other, then flat back underneath.
			const points = Array.from({ length: sides }, (_, i): V3 => {
				const t = i / (sides - 1);
				const a = Math.PI * t;
				const edge = t < 0.02 || t > 0.98;
				const c = -Math.cos(a);
				const out = Math.sign(c) * Math.abs(c) ** 0.75 * w * k * (edge ? 1.07 : 1);
				const rise = Math.sin(a) ** 0.8 * (top - sole - 0.022) + (edge ? 0 : 0.022);
				return [x + out, sole + rise, z * k + (small ? 0.004 : 0)];
			});
			return { points, shades: points.map(([, y]) => 0.55 + 0.45 * soft(0.0, 0.05, y)) };
		});
		s.loft(rings);
		s.cap(rings[0]!, true).cap(rings[rings.length - 1]!, true);
	}
}
