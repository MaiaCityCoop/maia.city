// Sleeves, bare arms and hands. A sleeve grows out of the same field as the shoulder of what it
// belongs to, so there is no seam to be seen but the one the shader sews.
import { B } from '../motion/bones';
import { type Fine, PAINT } from './paint';
import { type Hold, oval, Shape, type V3 } from './shape';
import { apart, armOf, type Sex, trunkOf } from './grow/anatomy';
import { Field, soft } from './grow/field';
import { armHold } from './grow/holds';
import { between } from '../random';
import { heights, hem, noise, ridge, wrap } from './grow/wrap';
import { joined, wholeField } from './trunk';

type Sleeve = {
	/** Metres off the shoulder. */
	top: number;
	from: number;
	ease: number;
	hang: number;
	folds: number;
	to?: number;
};
const SLEEVES: Record<'long' | 'thick' | 'short', Record<Sex, Sleeve>> = {
	long: {
		man: { top: 0.011, from: 0.895, ease: 0.013, hang: 0.055, folds: 0.009 },
		woman: { top: 0.011, from: 0.9, ease: 0.009, hang: 0.075, folds: 0.007 }
	},
	thick: {
		man: { top: 0.019, from: 0.885, ease: 0.027, hang: 0.045, folds: 0.01 },
		woman: { top: 0.019, from: 0.89, ease: 0.022, hang: 0.06, folds: 0.009 }
	},
	short: {
		man: { top: 0.005, from: 1.205, ease: 0.01, hang: 0.0, folds: 0.006 },
		woman: { top: 0.005, from: 1.275, ease: 0.007, hang: 0.02, folds: 0.005 }
	}
};
const ROWS = [
	...[0.92, 0.945, 0.97, 1.0, 1.03, 1.06, 1.085, 1.11, 1.135, 1.16, 1.19, 1.22, 1.25, 1.285],
	...[1.32, 1.35, 1.375, 1.395, 1.412, 1.427, 1.44]
];
const armField = (sex: Sex) =>
	new Field([
		...trunkOf(sex).map((l) => ({ ...l, away: (y: number) => (l.away?.(y) ?? 0) + apart(y) })),
		...armOf(sex)
	]);

function folds(most: number, right: boolean) {
	const seed = right ? 5.3 : 23.9;
	return (round: number, y: number): number => {
		const bend = 1 - soft(0.03, 0.15, Math.abs(y - 1.15));
		const cuff = 1 - soft(0.9, 1.0, y);
		const free = soft(1.4, 1.3, y);
		const lean = 1.4 * noise(round * 0.8 + seed, y * 5);
		const across = ridge(round * 0.6 + lean, y * 24 + round * 0.8 + seed) - 0.35;
		const along = ridge(round * 0.9 + seed, y * 2.6) - 0.4;
		return most * free * (across * (0.35 + 0.75 * bend + 0.5 * cuff) + 0.4 * along);
	};
}

function sleeve(s: Shape, right: boolean, c: Sleeve, paint: number, fine: Fine, sex: Sex): void {
	const close = fine === 'closest';
	const side = right ? 1 : -1;
	const rings = wrap({
		field: armField(sex),
		whole: wholeField(sex),
		rows: heights(ROWS, c.from, c.to ?? 1.452, close ? 1 : fine ? 2 : 4),
		sides: close ? 16 : fine ? 10 : 6,
		axis: (y) => [
			side * (y > 1.15 ? 0.183 + (1.43 - y) * 0.028 : 0.191 + (1.15 - y) * 0.012),
			0.013 - 0.05 * Math.max(1.12 - y, 0)
		],
		ease: (y) => between(c.ease, c.top + 0.005, soft(1.28, 1.39, y)) - 0.018 * soft(1.415, 1.45, y),
		...(c.hang < 1 && { hang: (y) => (y > 1.36 ? 9 : c.hang) }),
		...(fine && c.folds && { fold: folds(c.folds, right) }),
		most: (y, way) => (way[0] * side < 0.2 ? 0.062 : 0.09) + c.ease * (y > 1.4 ? 0.3 : 1),
		hold: armHold,
		skin: joined(sex),
		melts: 1.33
	});
	s.with(paint);
	if (!c.ease) s.loft(rings);
	else s.loft([...hem(rings[0]!, 0.004, 0.035, true).reverse(), ...rings]);
}

export function armsOf(cut: 'long' | 'thick' | 'short', fine: Fine, sex: Sex = 'man'): Shape {
	const s = new Shape();
	const spec = SLEEVES[cut][sex];
	for (const right of [false, true]) {
		if (cut === 'short') {
			const bare = { top: 0, from: 0.89, ease: 0, hang: 9, folds: 0, to: spec.from + 0.06 };
			sleeve(s, right, bare, PAINT.skin, fine, sex);
		}
		sleeve(s, right, spec, PAINT.top, fine, sex);
		hand(s, right, fine, sex === 'woman' ? 0.9 : 1);
	}
	return s;
}

/** y, half thickness, half width, middle in z: from the finger tips to the wrist. */
const HAND = [
	[0.735, 0.004, 0.012, -0.008],
	[0.748, 0.011, 0.028, -0.007],
	[0.775, 0.0135, 0.037, -0.006],
	[0.81, 0.0155, 0.041, -0.005],
	[0.84, 0.0175, 0.039, -0.004],
	[0.868, 0.0185, 0.031, -0.002],
	[0.895, 0.0195, 0.0265, 0],
	[0.93, 0.021, 0.028, 0.002]
] as const;

/** A hand at rest: the palm to the thigh, fingers half closed, the thumb in front. */
function hand(s: Shape, right: boolean, fine: Fine, k: number): void {
	const side = right ? 1 : -1;
	const own: Hold = [right ? B.handR : B.handL, 0, 0];
	const wrist: Hold = [right ? B.foreR : B.foreL, right ? B.handR : B.handL, 0.45];
	const close = fine === 'closest';
	const list = close ? HAND.slice(2) : fine ? HAND : [HAND[1], HAND[3], HAND[6]];
	const at = (y: number) => side * (0.194 - (0.89 - y) * 0.07);
	s.with(PAINT.skin, own);
	s.loft(
		list.map(([y, rx, rz, z]) => ({
			points: oval([at(y), y, z], rx * k, rz * k, close ? 10 : fine ? 8 : 5, 2.3),
			hold: y > 0.89 ? wrist : own,
			shade: y < 0.76 ? 0.7 : 0.9
		}))
	);
	if (!fine) return;
	const thumb: V3[] = [
		[at(0.86), 0.856, -0.026 * k],
		[at(0.83) - side * 0.008, 0.822, -0.05 * k],
		[at(0.8) - side * 0.014, 0.792, -0.058 * k],
		[at(0.77) - side * 0.018, 0.768, -0.056 * k]
	];
	s.tube(thumb, [0.0125 * k, 0.0115 * k, 0.0105 * k, 0.0065 * k], close ? 6 : 5);
	if (!close) return;
	// Four fingers, each a little more bent than the one before it.
	for (const [i, z, long] of [
		[0, -0.0305, 0.068],
		[1, -0.0115, 0.076],
		[2, 0.0075, 0.071],
		[3, 0.0255, 0.056]
	] as const) {
		const bend = 0.32 + 0.09 * i;
		const path: V3[] = [];
		let [x, y, a] = [at(0.79), 0.79, 0.1];
		for (let j = 0; j < 5; j++) {
			path.push([x, y, (z - 0.004) * k]);
			x -= side * Math.sin(a) * long * 0.3;
			y -= Math.cos(a) * long * 0.3;
			a += bend;
		}
		s.tube(path, [0.0095 * k, 0.0092 * k, 0.0086 * k, 0.0078 * k, 0.005 * k], 5);
	}
}
