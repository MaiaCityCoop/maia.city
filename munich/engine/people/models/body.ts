// Bodies in their clothes, made of oval rings from the pavement to the collar. Measures are those
// of a person of 1.76 m; a crowd gets its variety from height, girth, colours and which pieces
// are combined. `fine` is for people a few steps away, the other for everyone further off.
import { B } from '../motion/bones';
import { clamp } from '../random';
import { type Hold, oval, type Ring, Shape, type V3 } from './shape';

/** What a corner is painted with: a colour of its wearer, or a fixed one from 8 on. */
export const PAINT = {
	skin: 0,
	hair: 1,
	top: 2,
	bottom: 3,
	shoe: 4,
	shirt: 5,
	bag: 6,
	accent: 7,
	black: 8,
	steel: 9,
	white: 10,
	glass: 11,
	/** The top's colour with a strip of shirt where its front is open. */
	open: 12
} as const;

/** y, half width, half depth, middle of the depth. */
type Band = readonly [number, number, number, number];

const soft = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};

/** Trunk corners follow the chest above the waist and the hips below it. */
const trunk = (y: number): Hold => [B.hips, B.chest, soft(0.98, 1.2, y)];

/** A skirt or a coat's tail swings with the leg on its side. */
function tail(p: V3): Hold {
	const share = 0.85 * soft(0.95, 0.72, p[1]) * soft(0.0, 0.09, Math.abs(p[0]));
	return [B.hips, p[0] < 0 ? B.thighL : B.thighR, share];
}

function bands(list: readonly Band[], sides: number, square: number): Ring[] {
	return list.map(([y, rx, rz, z]) => ({
		points: oval([0, y, z], rx, rz, sides, square),
		hold: trunk(y)
	}));
}

export type Cut = 'jacket' | 'shirt' | 'coat' | 'dress' | 'puffer';

const TRUNKS: Record<Cut, readonly Band[]> = {
	jacket: [
		[0.8, 0.186, 0.128, 0.004],
		[0.92, 0.182, 0.13, 0.004],
		[1.06, 0.168, 0.119, 0.002],
		[1.2, 0.178, 0.123, -0.002],
		[1.32, 0.193, 0.124, 0],
		[1.405, 0.202, 0.104, 0.008],
		[1.452, 0.17, 0.08, 0.012],
		[1.482, 0.098, 0.07, 0.013],
		[1.522, 0.074, 0.071, 0.012]
	],
	shirt: [
		[0.86, 0.184, 0.132, 0.004],
		[0.95, 0.18, 0.128, 0.004],
		[1.07, 0.163, 0.112, 0.004],
		[1.2, 0.17, 0.114, -0.002],
		[1.32, 0.183, 0.116, 0],
		[1.4, 0.193, 0.097, 0.008],
		[1.446, 0.162, 0.074, 0.012],
		[1.474, 0.09, 0.063, 0.013],
		[1.486, 0.067, 0.062, 0.012]
	],
	coat: [
		[0.52, 0.215, 0.16, 0.008],
		[0.7, 0.203, 0.149, 0.006],
		[0.88, 0.19, 0.137, 0.004],
		[1.06, 0.168, 0.122, 0.002],
		[1.2, 0.18, 0.126, -0.002],
		[1.32, 0.195, 0.126, 0],
		[1.405, 0.204, 0.105, 0.008],
		[1.454, 0.172, 0.082, 0.012],
		[1.486, 0.102, 0.074, 0.013],
		[1.532, 0.078, 0.076, 0.012]
	],
	dress: [
		[0.5, 0.235, 0.185, 0.01],
		[0.68, 0.212, 0.163, 0.008],
		[0.86, 0.182, 0.136, 0.006],
		[0.98, 0.158, 0.116, 0.004],
		[1.09, 0.13, 0.095, 0.004],
		[1.22, 0.15, 0.108, -0.006],
		[1.32, 0.166, 0.108, 0],
		[1.4, 0.182, 0.088, 0.008],
		[1.444, 0.152, 0.068, 0.012],
		[1.468, 0.086, 0.06, 0.013]
	],
	puffer: [
		[0.83, 0.19, 0.138, 0.004],
		[0.87, 0.21, 0.155, 0.004],
		[0.96, 0.204, 0.15, 0.004],
		[1.0, 0.212, 0.156, 0.003],
		[1.1, 0.204, 0.15, 0.002],
		[1.14, 0.213, 0.156, 0],
		[1.25, 0.21, 0.154, 0],
		[1.37, 0.214, 0.132, 0.006],
		[1.446, 0.184, 0.104, 0.01],
		[1.484, 0.114, 0.086, 0.013],
		[1.53, 0.086, 0.086, 0.012]
	]
};
/** Which bands the far model may leave out. */
const thin = <T>(list: readonly T[], fine: boolean) =>
	fine ? [...list] : list.filter((_, i) => i % 2 === 0 || i === list.length - 1);

export function trunkOf(cut: Cut, fine: boolean): Shape {
	const s = new Shape().with(cut === 'jacket' || cut === 'coat' ? PAINT.open : PAINT.top);
	const sides = fine ? 16 : 7;
	const rings = bands(thin(TRUNKS[cut], fine), sides, 2.5);
	const last = rings[rings.length - 1]!;
	const [, y, z] = last.points[0]!;
	// The collar turns in, so nobody looks down a hollow neck.
	rings.push({ points: oval([0, y - 0.012, z - 0.06], 0.045, 0.045, sides), hold: trunk(y) });
	// The hem closes under the trunk, dark as the inside of a coat is.
	const low = TRUNKS[cut][0]!;
	rings.unshift({
		points: oval([0, low[0] + 0.02, low[3]], low[1] * 0.8, low[2] * 0.8, sides, 2.5),
		hold: trunk(low[0]),
		shade: 0.35
	});
	s.loft(rings);
	for (const c of s.corners) if (c.p[1] < 0.96) c.hold = tail(c.p);
	return s;
}

/** y, half width, half depth, middle in x and z. */
type Limb = readonly [number, number, number, number, number];
const TROUSERS: readonly Limb[] = [
	[0.03, 0.05, 0.068, 0.09, -0.008],
	[0.12, 0.052, 0.064, 0.09, 0.0],
	[0.28, 0.056, 0.064, 0.09, 0.006],
	[0.4, 0.06, 0.068, 0.09, 0.008],
	[0.5, 0.063, 0.07, 0.09, 0],
	[0.62, 0.071, 0.081, 0.09, 0],
	[0.76, 0.082, 0.096, 0.089, 0.002],
	[0.88, 0.086, 0.11, 0.085, 0.006]
];
const BARE: readonly Limb[] = [
	[0.05, 0.034, 0.042, 0.09, 0.008],
	[0.13, 0.034, 0.04, 0.09, 0.006],
	[0.28, 0.048, 0.054, 0.09, 0.014],
	[0.38, 0.05, 0.056, 0.09, 0.012],
	[0.47, 0.048, 0.053, 0.09, -0.002],
	[0.54, 0.052, 0.058, 0.09, -0.002],
	[0.7, 0.07, 0.08, 0.09, 0]
];
const SHORTS: readonly Limb[] = [
	[0.52, 0.088, 0.098, 0.093, 0],
	[0.68, 0.09, 0.102, 0.091, 0.002],
	[0.88, 0.087, 0.112, 0.085, 0.006]
];

/** A leg bends over a hand's breadth at the knee, not at one ring. */
function legHold(y: number, right: boolean): Hold {
	const [thigh, shin, foot] = right ? [B.thighR, B.shinR, B.footR] : [B.thighL, B.shinL, B.footL];
	if (y > 0.8) return [thigh, B.hips, 0.5 * soft(0.8, 0.95, y)];
	if (y > 0.3) return [shin, thigh, soft(0.42, 0.55, y)];
	return [shin, foot, 0.55 * soft(0.12, 0.03, y)];
}

function legs(s: Shape, list: readonly Limb[], sides: number): void {
	for (const right of [false, true]) {
		const rings = list.map(
			([y, rx, rz, x, z]): Ring => ({
				points: oval([right ? x : -x, y, z], rx, rz, sides, 2.1),
				hold: legHold(y, right)
			})
		);
		s.loft(rings);
	}
}

const SEAT: readonly Band[] = [
	[0.79, 0.05, 0.05, 0.01],
	[0.83, 0.146, 0.106, 0.008],
	[0.91, 0.166, 0.115, 0.006],
	[1.0, 0.15, 0.1, 0.004],
	[1.05, 0.138, 0.09, 0.004]
];

export type Legwear = 'trousers' | 'shorts' | 'tights' | 'bare';

export function legsOf(wear: Legwear, fine: boolean): Shape {
	const s = new Shape();
	const sides = fine ? 9 : 5;
	const long = wear === 'trousers';
	if (!long) {
		s.with(wear === 'tights' ? PAINT.bottom : PAINT.skin);
		legs(s, thin(BARE, fine), sides);
	}
	s.with(PAINT.bottom);
	if (long) legs(s, fine ? TROUSERS : TROUSERS.filter((_, i) => i % 2 === 0 || i === 7), sides);
	if (wear === 'shorts') legs(s, SHORTS, sides);
	if (long || wear === 'shorts') s.loft(bands(thin(SEAT, fine), fine ? 12 : 6, 2.4));
	shoes(s, fine);
	return s;
}

/** z, half width, top, sole. Heel first. */
const SHOE: readonly (readonly [number, number, number, number])[] = [
	[0.082, 0.02, 0.055, 0.02],
	[0.066, 0.034, 0.088, 0.003],
	[0.0, 0.038, 0.1, 0.002],
	[-0.06, 0.042, 0.075, 0.002],
	[-0.12, 0.047, 0.056, 0.002],
	[-0.168, 0.038, 0.044, 0.006],
	[-0.192, 0.016, 0.03, 0.014]
];

function shoes(s: Shape, fine: boolean): void {
	const sides = fine ? 8 : 5;
	for (const right of [false, true]) {
		s.with(PAINT.shoe, [right ? B.footR : B.footL, 0, 0]);
		const list = fine ? SHOE : [SHOE[1]!, SHOE[3]!, SHOE[5]!];
		const rings = list.map(([z, w, top, sole]): Ring => {
			const x = right ? 0.092 - z * 0.08 : -0.092 + z * 0.08;
			// A flat sole and a round upper, going round from the sole's one edge over the top.
			const points = Array.from({ length: sides }, (_, i): V3 => {
				const a = Math.PI * (-0.12 + (1.24 * i) / (sides - 1));
				return [x - Math.cos(a) * w, Math.max(sole, sole + Math.sin(a) * (top - sole)), z];
			});
			return { points };
		});
		s.loft(rings);
		s.cap(rings[0]!, true).cap(rings[rings.length - 1]!, true);
	}
}

/** y, half width, half depth of a sleeve or a bare arm, from the wrist up. */
type Sleeve = readonly (readonly [number, number, number])[];
const SLEEVES: Record<'long' | 'thick' | 'short' | 'bare', Sleeve> = {
	long: [
		[0.885, 0.036, 0.04],
		[0.98, 0.041, 0.045],
		[1.1, 0.047, 0.05],
		[1.18, 0.049, 0.053],
		[1.29, 0.054, 0.061],
		[1.37, 0.057, 0.066],
		[1.425, 0.045, 0.056],
		[1.452, 0.016, 0.022]
	],
	thick: [
		[0.88, 0.044, 0.048],
		[0.93, 0.055, 0.06],
		[1.03, 0.056, 0.06],
		[1.13, 0.06, 0.064],
		[1.24, 0.066, 0.071],
		[1.35, 0.068, 0.077],
		[1.425, 0.054, 0.066],
		[1.458, 0.018, 0.026]
	],
	short: [
		[1.2, 0.057, 0.064],
		[1.29, 0.055, 0.062],
		[1.37, 0.056, 0.064],
		[1.42, 0.044, 0.054],
		[1.446, 0.015, 0.02]
	],
	bare: [
		[0.88, 0.024, 0.029],
		[0.95, 0.029, 0.034],
		[1.07, 0.038, 0.041],
		[1.14, 0.036, 0.039],
		[1.24, 0.043, 0.047]
	]
};

function armHold(y: number, right: boolean): Hold {
	const [up, fore] = right ? [B.upperR, B.foreR] : [B.upperL, B.foreL];
	return y > 1.4 ? [up, B.chest, 0.35 * soft(1.4, 1.47, y)] : [fore, up, soft(1.08, 1.2, y)];
}

export function armsOf(cut: 'long' | 'thick' | 'short', fine: boolean): Shape {
	const s = new Shape();
	const sides = fine ? 8 : 5;
	const sleeve = (list: Sleeve) => {
		for (const right of [false, true])
			s.loft(
				thin(list, fine).map(([y, rx, rz]): Ring => {
					const x = (right ? 1 : -1) * (0.194 - 0.004 * soft(1.2, 1.45, y));
					return { points: oval([x, y, 0.008], rx, rz, sides, 2), hold: armHold(y, right) };
				})
			);
	};
	if (cut === 'short') {
		s.with(PAINT.skin);
		sleeve(SLEEVES.bare);
	}
	s.with(PAINT.top);
	sleeve(SLEEVES[cut]);
	hands(s, fine);
	return s;
}

/** Hands hang half closed, thumb to the front. */
function hands(s: Shape, fine: boolean): void {
	const list: Sleeve = fine
		? [
				[0.705, 0.006, 0.012],
				[0.73, 0.013, 0.027],
				[0.775, 0.017, 0.038],
				[0.82, 0.017, 0.041],
				[0.862, 0.019, 0.032],
				[0.895, 0.022, 0.028]
			]
		: [
				[0.715, 0.008, 0.02],
				[0.8, 0.018, 0.04],
				[0.895, 0.022, 0.028]
			];
	for (const right of [false, true]) {
		const x = right ? 0.194 : -0.194;
		s.with(PAINT.skin, [right ? B.handR : B.handL, 0, 0]);
		s.loft(
			list.map(([y, rx, rz]) => ({
				points: oval([x - (right ? 1 : -1) * (0.89 - y) * 0.09, y, -0.004], rx, rz, fine ? 7 : 4, 2)
			}))
		);
		if (fine)
			s.tube(
				[
					[x, 0.845, -0.03],
					[x - (right ? 0.012 : -0.012), 0.805, -0.053],
					[x - (right ? 0.018 : -0.018), 0.77, -0.058]
				],
				[0.012, 0.011, 0.007],
				5
			);
	}
}
