// The measured crowd from 24 metres on: every piece is one skin over a few rings whose sizes were
// read off the finished clothes of the grade before it, so that nobody changes shape at that line.
// Between 30 and 96 triangles a piece; the hold of every corner is that of the finer models.
import { B } from '../motion/bones';
import { type Cut, type Legwear, PAINT, type Sleeves } from '../models/body';
import type { Sex } from '../models/grow/anatomy';
import { armHold, headHold, skirtHold, trouserHold, trunkHold } from '../models/grow/holds';
import type { Hair } from '../models/head';
import { type Hold, oval, type Ring, Shape, type V3 } from '../models/shape';

/** Height, half the width, and how far it reaches to the front and to the back. */
type Row = readonly [y: number, wide: number, front: number, back: number];
type HoldOf = (p: V3) => Hold;

/** Six corners with one at either side, or four: both show their full width from ahead. */
function ring([y, wide, front, back]: Row, hold: HoldOf, x = 0, sides = 6): Ring {
	const [middle, deep] = [(back - front) / 2 + front, (back - front) / 2];
	const [turn, full] = sides === 6 ? [Math.PI / 6, 1.08] : [0, 1];
	const points = oval([x, y, middle], wide, deep * full, sides, 2.3, turn);
	return { points, holds: points.map(hold) };
}

const TOPS: Record<Sex, Row[]> = {
	man: [
		[0.885, 0.177, -0.166, 0.158],
		[1.04, 0.162, -0.156, 0.148],
		[1.2, 0.163, -0.141, 0.139],
		[1.36, 0.172, -0.113, 0.126],
		[1.44, 0.186, -0.076, 0.11],
		[1.505, 0.078, -0.03, 0.088]
	],
	woman: [
		[0.885, 0.202, -0.15, 0.142],
		[1.04, 0.186, -0.147, 0.14],
		[1.2, 0.168, -0.146, 0.141],
		[1.36, 0.168, -0.122, 0.126],
		[1.437, 0.177, -0.07, 0.102],
		[1.5, 0.074, -0.02, 0.08]
	]
};
const skirt = (low: Row, over: Row, waist: number): Row[] => [
	low,
	over,
	[1.1, waist, -0.146, 0.14],
	[1.3, 0.16, -0.136, 0.136],
	...TOPS.woman.slice(4)
];
/** Thicker cloth by so many metres, and a hem at another height. */
const wider = (rows: Row[], by: number, hem?: Row): Row[] => {
	const all = rows.map(([y, wide, front, back], i): Row => {
		const much = i > 3 ? by * 0.4 : by;
		return [y, wide + much, front - much, back + much];
	});
	return hem ? [hem, ...all.slice(1)] : all;
};

function rowsOf(cut: Cut, sex: Sex): Row[] {
	if (cut === 'dress')
		return skirt([0.56, 0.278, -0.245, 0.232], [0.95, 0.197, -0.168, 0.16], 0.152);
	if (cut === 'midi') return skirt([0.32, 0.29, -0.25, 0.24], [0.95, 0.2, -0.163, 0.156], 0.155);
	if (cut === 'jacket')
		return wider(TOPS[sex], 0.009, [0.82, TOPS[sex][0]![1] + 0.01, -0.168, 0.16]);
	if (cut === 'puffer') return wider(TOPS[sex], 0.018);
	if (cut === 'coat') return wider(TOPS[sex], 0.014, [0.54, 0.222, -0.214, 0.206]);
	return TOPS[sex];
}

export function smallTop(cut: Cut, sex: Sex): Shape {
	const long = cut === 'dress' || cut === 'midi' || cut === 'coat';
	const hold = long ? skirtHold : trunkHold;
	return new Shape().with(PAINT.top).loft(rowsOf(cut, sex).map((row) => ring(row, hold)));
}

/** One leg on the right side, as rows about its own middle; the left one is its mirror. */
type Tube = readonly [y: number, x: number, wide: number, front: number, back: number];
const mirror = (x: number, right: boolean) => (right ? x : -x);
const tube = (rows: readonly Tube[], right: boolean, hold: HoldOf): Ring[] =>
	rows.map(([y, x, wide, front, back]) => ring([y, wide, front, back], hold, mirror(x, right), 4));

const SKIN_LEG: Tube[] = [
	[0.07, 0.095, 0.036, -0.05, 0.052],
	[0.34, 0.096, 0.056, -0.034, 0.082],
	[0.52, 0.086, 0.056, -0.066, 0.062]
];
const SEAT: Record<Sex, Tube[]> = {
	man: [
		[0.78, 0.085, 0.086, -0.12, 0.08],
		[0.96, 0.079, 0.079, -0.145, 0.095]
	],
	woman: [
		[0.78, 0.092, 0.093, -0.12, 0.094],
		[0.96, 0.091, 0.091, -0.133, 0.12]
	]
};
const TROUSERS: Tube[] = [
	[0.07, 0.092, 0.062, -0.07, 0.085],
	[0.5, 0.089, 0.073, -0.107, 0.081]
];

function clothOf(wear: Legwear, sex: Sex): Tube[] {
	if (wear === 'shorts') return [[0.47, 0.09, 0.082, -0.115, 0.083], ...SEAT[sex]];
	if (wear === 'cropped') return [[0.16, 0.092, 0.058, -0.05, 0.085], TROUSERS[1]!, ...SEAT[sex]];
	const close = wear === 'tights' ? 0.012 : 0;
	return [...TROUSERS, ...SEAT[sex]].map(([y, x, wide, front, back]): Tube => {
		return [y, x, wide - close, front + close, back - close];
	});
}

export function smallLower(wear: Legwear, sex: Sex): Shape {
	const s = new Shape();
	const bare = wear === 'bare' || wear === 'skirt';
	for (const right of [false, true]) {
		const upper: Tube = [0.8, 0.088, 0.078, -0.092, 0.08];
		const skin = bare ? [...SKIN_LEG, upper] : wear === 'shorts' ? SKIN_LEG : [];
		if (skin.length) s.with(PAINT.skin).loft(tube(skin, right, trouserHold));
		if (!bare) s.with(PAINT.bottom).loft(tube(clothOf(wear, sex), right, trouserHold));
		if (wear === 'cropped') s.with(PAINT.skin).loft(tube(SKIN_LEG.slice(0, 2), right, trouserHold));
		const x = mirror(0.095, right);
		s.with(PAINT.shoe, [right ? B.footR : B.footL, 0, 0]).loft([
			{ points: oval([x, 0.004, -0.045], 0.046, 0.13, 4, 3) },
			{ points: oval([x, 0.075, 0.012], 0.036, 0.055, 4, 2.4) }
		]);
	}
	if (wear === 'skirt')
		s.with(PAINT.bottom).loft(
			(
				[
					[0.52, 0.235, -0.2, 0.19],
					[0.78, 0.206, -0.165, 0.155],
					[0.97, 0.182, -0.138, 0.13]
				] as Row[]
			).map((row) => ring(row, skirtHold))
		);
	return s;
}

const HAND: Tube[] = [
	[0.725, 0.172, 0.012, -0.034, 0.012],
	[0.8, 0.168, 0.03, -0.042, 0.03],
	[0.895, 0.194, 0.022, -0.027, 0.027]
];
/** The top lies in the slope of the shoulder; the trunk closes it. */
const SHOULDER: Tube = [1.42, 0.186, 0.026, -0.05, 0.064];

export function smallSleeves(cut: Sleeves): Shape {
	const s = new Shape();
	const by = cut === 'thick' ? 0.01 : 0;
	const top: Tube = [SHOULDER[0], SHOULDER[1], 0.024 + by, -0.05 - by, 0.064 + by];
	const long: Tube[] = [
		[0.89, 0.194, 0.038 + by, -0.043 - by, 0.041 + by],
		[1.13, 0.189, 0.05 + by, -0.056 - by, 0.059 + by],
		[1.33, 0.186, 0.058 + by, -0.06 - by, 0.078 + by],
		top
	];
	const short: Tube[] = [
		[1.245, 0.187, 0.06, -0.062, 0.076],
		[1.35, 0.186, 0.057, -0.06, 0.077],
		top
	];
	const [elbow, deltoid] = [
		[1.13, 0.19, 0.041, -0.044, 0.039],
		[1.27, 0.188, 0.05, -0.048, 0.062]
	] as const;
	const bare = cut === 'none' ? [elbow, deltoid, top] : cut === 'short' ? [elbow, deltoid] : [];
	// An arm ends in the slope from the neck to the outside of the shoulder.
	const sloped = (rings: Ring[]): Ring[] =>
		rings.map((one) => {
			if (one.points[0]![1] !== top[0]) return one;
			const points = one.points.map(([x, y, z]): V3 => [x, y - 1.25 * (Math.abs(x) - 0.18), z]);
			return { points, holds: points.map(armHold) };
		});
	/** It closes to a point inside the chest, so that nobody looks into it from beside. */
	const end = (right: boolean): Ring => {
		const inside: V3 = [mirror(0.13, right), 1.4, 0.01];
		return { points: Array(4).fill(inside), holds: Array(4).fill([B.chest, 0, 0]) };
	};
	for (const right of [false, true]) {
		s.with(PAINT.skin).loft(sloped(tube([...HAND, ...bare], right, armHold)));
		if (cut !== 'none')
			s.with(PAINT.top).loft([
				...sloped(tube(cut === 'short' ? short : long, right, armHold)),
				end(right)
			]);
	}
	return s;
}

export function smallSkull(): Shape {
	const rows: Row[] = [
		[1.455, 0.064, -0.045, 0.074],
		[1.545, 0.055, -0.062, 0.056],
		[1.57, 0.058, -0.092, 0.06],
		[1.645, 0.077, -0.096, 0.094],
		[1.72, 0.066, -0.08, 0.096],
		[1.768, 0.024, -0.03, 0.045]
	];
	return new Shape().with(PAINT.skin).loft(rows.map((row) => ring(row, headHold)));
}

const ON_HEAD: Hold = [B.head, 0, 0];
/**
 * A ring round the skull that is low behind and high over the forehead; `aside` says how far up it
 * is over the ears, 0 as behind, 1 as in front.
 */
function round(
	wide: number,
	front: number,
	back: number,
	low: number,
	high: number,
	aside = 0
): Ring {
	const { points } = ring([0, wide, front, back], () => ON_HEAD);
	const at = (z: number) => (z < -0.03 ? high : z < 0.05 ? low + (high - low) * aside : low);
	return { points: points.map(([x, , z]) => [x, at(z), z] as const) };
}
const CROWN = [round(0.074, -0.07, 0.09, 1.756, 1.762), round(0.03, -0.024, 0.045, 1.788, 1.786)];

/** What is left of the hair of men who shave or crop it. */
export type Cropped = 'shaved' | 'shorn' | '';

export function smallLocks(kind: Hair, cropped: Cropped = ''): Shape {
	const hat = kind === 'beanie' || kind === 'cap' || kind === 'sunhat';
	const s = new Shape().with(
		hat ? PAINT.accent : kind === 'hood' ? PAINT.top : PAINT.hair,
		ON_HEAD
	);
	// Nothing of it shows: it lies inside the skull.
	if (cropped === 'shaved') return s.face([0, 1.68, 0], [0.01, 1.68, 0], [0, 1.69, 0.01]);
	const low = { long: 1.455, fringe: 1.5, hood: 1.44, beanie: 1.63, cap: 1.66, sunhat: 1.69 };
	const down = (low as Partial<Record<Hair, number>>)[kind] ?? 1.592;
	const front = kind === 'fringe' ? 1.675 : hat ? 1.69 : 1.715;
	const wide = kind === 'long' || kind === 'fringe' ? 0.1 : kind === 'hood' ? 0.112 : 0.085;
	const full = wide > 0.09;
	if (cropped)
		return s.loft([
			round(0.08, -0.082, 0.102, 1.63, 1.722, 0.5),
			round(0.0715, -0.0905, 0.103, 1.712, 1.728, 0.3),
			round(0.03, -0.034, 0.05, 1.772, 1.772)
		]);
	s.loft([
		round(wide, -0.09, full ? 0.124 : 0.112, down, front, full ? 0.06 : hat ? 0.2 : 0.5),
		round(0.089, -0.097, 0.113, 1.692, front + 0.02),
		...CROWN
	]);
	if (kind === 'bun')
		s.tube(
			[
				[0, 1.7, 0.1],
				[0, 1.735, 0.155]
			],
			[0.034, 0.03],
			4
		);
	if (kind === 'cap')
		s.quad(
			[-0.062, 1.692, -0.085],
			[0.062, 1.692, -0.085],
			[0.045, 1.672, -0.172],
			[-0.045, 1.672, -0.172]
		);
	if (kind === 'sunhat')
		s.loft([
			{ points: oval([0, 1.682, 0.008], 0.18, 0.2, 6, 2) },
			{ points: oval([0, 1.702, 0.008], 0.086, 0.1, 6, 2) }
		]);
	return s;
}

/** From one ear round the chin to the other, below the mouth in the middle, with a moustache. */
export function smallBeard(): Shape {
	const row = (ear: number, cheek: number, chin: number, out: number): Ring => ({
		points: [
			[-0.08, ear, 0.01],
			[-0.066 - out, cheek, -0.058],
			[-0.022, chin, -0.099 - out],
			[0.022, chin, -0.099 - out],
			[0.066 + out, cheek, -0.058],
			[0.08, ear, 0.01]
		]
	});
	const s = new Shape().with(PAINT.hair, ON_HEAD);
	s.loft([row(1.622, 1.578, 1.555, -0.006), row(1.66, 1.632, 1.601, 0.004)], false);
	return s.quad(
		[-0.03, 1.613, -0.101],
		[0.03, 1.613, -0.101],
		[0.02, 1.627, -0.104],
		[-0.02, 1.627, -0.104]
	);
}
