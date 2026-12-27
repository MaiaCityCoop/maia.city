// The same bodies for people more than a street's width away: five pieces of at most thirty-two
// triangles each, so a full square costs a third of what it did and nobody sees the difference.
import { B } from '../motion/bones';
import { type Cut, type Legwear, PAINT, type Sleeves } from './body';
import type { Sex } from './grow/anatomy';
import type { Hair } from './head';
import { isMeasured } from '../measured';
import { smallLocks, smallLower, smallSkull, smallSleeves, smallTop } from '../measured/small';
import { type Hold, oval, type Ring, Shape } from './shape';

type Band = readonly [y: number, wide: number, deep: number, up: number];
const TRUNK: Band[] = [
	[0.8, 0.175, 0.125, 0],
	[1.1, 0.165, 0.115, 0.6],
	[1.4, 0.188, 0.098, 1],
	[1.49, 0.07, 0.066, 1]
];
const LONG = (hem: number, wide: number): Band[] => [[hem, wide, 0.16, 0], ...TRUNK.slice(1)];
const TRUNKS: Record<Cut, Band[]> = {
	jacket: TRUNK,
	shirt: TRUNK,
	coat: LONG(0.52, 0.2),
	dress: LONG(0.56, 0.24),
	midi: LONG(0.32, 0.26),
	puffer: TRUNK.map(([y, w, d, up]): Band => [y, w * 1.1, d * 1.22, up])
};

export function smallTrunk(cut: Cut, sex: Sex = 'man', hem?: number): Shape {
	if (isMeasured()) return smallTop(cut, sex, hem);
	return new Shape().with(PAINT.top).loft(
		TRUNKS[cut].map(([y, wide, deep, up]) => ({
			points: oval([0, y, 0.004], wide, deep, 5, 2.3),
			hold: [B.hips, B.chest, up] as Hold
		}))
	);
}

const ring = (x: number, y: number, z: number, r: number, bone: number): Ring => ({
	points: oval([x, y, z], r, r * 1.1, 3, 2),
	hold: [bone, 0, 0]
});

export function smallLegs(wear: Legwear, sex: Sex = 'man'): Shape {
	if (isMeasured()) return smallLower(wear, sex);
	const s = new Shape();
	const [upper, lower] = {
		trousers: [PAINT.bottom, PAINT.bottom],
		cropped: [PAINT.bottom, PAINT.bottom],
		shorts: [PAINT.bottom, PAINT.skin],
		skirt: [PAINT.bottom, PAINT.skin],
		tights: [PAINT.bottom, PAINT.bottom],
		bare: [PAINT.skin, PAINT.skin]
	}[wear];
	const wide = wear === 'trousers' ? 1.25 : 1;
	for (const right of [false, true]) {
		const x = right ? 0.09 : -0.09;
		const [thigh, shin, foot] = right ? [B.thighR, B.shinR, B.footR] : [B.thighL, B.shinL, B.footL];
		const knee = ring(x, 0.5, 0, 0.066 * wide, shin);
		s.with(upper).loft([knee, ring(x, 0.92, 0, 0.1, thigh)]);
		s.with(lower).loft([ring(x, 0.05, 0.005, 0.05 * wide, foot), knee]);
		s.with(PAINT.shoe, [foot, 0, 0]);
		s.loft([
			{ points: oval([x, 0.09, 0.03], 0.045, 0.06, 3, 2) },
			{ points: oval([x, 0.03, -0.19], 0, 0, 3, 2) }
		]);
	}
	return s;
}

export function smallArms(cut: Sleeves): Shape {
	if (isMeasured()) return smallSleeves(cut);
	const s = new Shape();
	const wide = cut === 'thick' ? 1.3 : 1;
	for (const right of [false, true]) {
		const x = right ? 0.194 : -0.194;
		const [up, fore, hand] = right ? [B.upperR, B.foreR, B.handR] : [B.upperL, B.foreL, B.handL];
		const elbow = ring(x, 1.13, 0.01, 0.05 * wide, fore);
		s.with(cut === 'none' ? PAINT.skin : PAINT.top).loft([
			elbow,
			ring(x * 0.97, 1.432, 0.008, 0.054 * wide, up)
		]);
		s.with(cut === 'short' || cut === 'none' ? PAINT.skin : PAINT.top);
		s.loft([ring(x, 0.87, 0, 0.04 * wide, fore), elbow]);
		s.with(PAINT.skin, [hand, 0, 0]);
		s.loft([
			{ points: oval([x * 0.96, 0.73, 0], 0, 0, 3, 2) },
			{ points: oval([x, 0.88, 0], 0.03, 0.045, 3, 2) }
		]);
	}
	return s;
}

const ON_HEAD: Hold = [B.head, 0, 0];

export function smallHead(): Shape {
	if (isMeasured()) return smallSkull();
	return new Shape()
		.with(PAINT.skin, ON_HEAD)
		.loft([
			{ points: oval([0, 1.46, 0.012], 0.055, 0.058, 5, 2), hold: [B.chest, 0, 0] },
			{ points: oval([0, 1.56, -0.012], 0.058, 0.088, 5, 2) },
			{ points: oval([0, 1.66, 0], 0.078, 0.104, 5, 2) },
			{ points: oval([0, 1.75, 0.006], 0.04, 0.05, 5, 2) }
		]);
}

/** A cap of hair, open at the face; long hair hangs to the collar behind. */
/** `style`, `lowest` and `back` are for the measured heads: its name, its lowest point, how far out. */
export function smallHair(kind: Hair, style = '', lowest = 1.5, back = 0.11): Shape {
	if (isMeasured()) return smallLocks(kind, style, lowest, back);
	const hat = kind === 'beanie' || kind === 'cap' || kind === 'sunhat';
	const s = new Shape().with(
		hat ? PAINT.accent : kind === 'hood' ? PAINT.top : PAINT.hair,
		ON_HEAD
	);
	const low = kind === 'long' || kind === 'hood' ? 1.44 : kind === 'bun' ? 1.56 : 1.58;
	const tilted = (r: number, back: number, front: number) => ({
		// It starts at the back of the head and goes round over the forehead.
		points: oval([0, 0, 0.008], 0.083 * r, 0.112 * r, 6, 2).map(
			([x, , z]) => [x, back + ((front - back) * (0.12 - z)) / 0.224, z] as const
		)
	});
	return s.loft([tilted(1.03, low, 1.705), tilted(1.06, 1.69, 1.74), tilted(0, 1.795, 1.795)]);
}
