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
export function ring([y, wide, front, back]: Row, hold: HoldOf, x = 0, sides = 6): Ring {
	const [middle, deep] = [(back - front) / 2 + front, (back - front) / 2];
	// Five have one of their corners at the chin.
	const [turn, full] = sides === 6 ? [Math.PI / 6, 1.08] : [sides === 5 ? Math.PI : 0, 1];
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

export function rowsOf(cut: Cut, sex: Sex): Row[] {
	if (cut === 'dress')
		return skirt([0.56, 0.278, -0.245, 0.232], [0.95, 0.197, -0.168, 0.16], 0.152);
	if (cut === 'midi') return skirt([0.32, 0.29, -0.25, 0.24], [0.95, 0.2, -0.163, 0.156], 0.155);
	if (cut === 'jacket')
		return wider(TOPS[sex], 0.009, [0.82, TOPS[sex][0]![1] + 0.01, -0.168, 0.16]);
	if (cut === 'puffer') return wider(TOPS[sex], 0.018);
	if (cut === 'coat') return wider(TOPS[sex], 0.014, [0.54, 0.222, -0.214, 0.206]);
	return TOPS[sex];
}

export function smallTop(cut: Cut, sex: Sex, hem?: number): Shape {
	const long = cut === 'dress' || cut === 'midi' || cut === 'coat';
	const hold = long ? skirtHold : trunkHold;
	const rows = rowsOf(cut, sex);
	if (hem !== undefined) {
		// Between the hem it is drawn with and the row above it lies any other.
		const [low, over] = [rows[0]!, rows[1]!];
		const t = Math.min((hem - low[0]) / (over[0] - low[0]), 0.9);
		const at = (k: 1 | 2 | 3) => low[k] + (over[k] - low[k]) * t;
		rows[0] = [Math.min(hem, over[0] - 0.02), at(1), at(2), at(3)];
	}
	return new Shape().with(PAINT.top).loft(rows.map((row) => ring(row, hold)));
}

/** One leg on the right side, as rows about its own middle; the left one is its mirror. */
export type Tube = readonly [y: number, x: number, wide: number, front: number, back: number];
export const mirror = (x: number, right: boolean) => (right ? x : -x);
export const tube = (rows: readonly Tube[], right: boolean, hold: HoldOf, sides = 4): Ring[] =>
	rows.map(([y, x, wide, front, back]) =>
		ring([y, wide, front, back], hold, mirror(x, right), sides)
	);

const SKIN_LEG: Tube[] = [
	[0.07, 0.095, 0.036, -0.05, 0.052],
	[0.34, 0.096, 0.056, -0.034, 0.082],
	[0.52, 0.086, 0.056, -0.066, 0.062]
];
const SEAT: Record<Sex, Tube[]> = {
	man: [
		[0.78, 0.085, 0.086, -0.12, 0.08],
		[1, 0.075, 0.075, -0.13, 0.086]
	],
	woman: [
		[0.78, 0.092, 0.093, -0.12, 0.094],
		[1, 0.084, 0.084, -0.12, 0.108]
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
	[0.757, 0.168, 0.014, -0.036, 0.012],
	[0.83, 0.17, 0.03, -0.042, 0.03],
	[0.895, 0.194, 0.022, -0.027, 0.027]
];
/** Where an arm ends: at the bone of the shoulder, in the slope of the trunk. */
const BONE: V3 = [0.194, 1.441, 0.012];

/** Both arms with their hands fit into two chunks of the library, a hundred corners each. */
export function smallSleeves(cut: Sleeves): Shape {
	const s = new Shape();
	const by = cut === 'thick' ? 0.01 : 0;
	const cuff: Tube = [0.89, 0.194, 0.038 + by, -0.043 - by, 0.041 + by];
	const elbow: Tube = [1.13, 0.189, 0.05 + by, -0.056 - by, 0.059 + by];
	const muscle: Tube = [1.352, 0.186, 0.058 + by, -0.06 - by, 0.078 + by];
	const hem: Tube = [1.245, 0.187, 0.06, -0.062, 0.076];
	const own: Tube = [1.13, 0.19, 0.043, -0.046, 0.041];
	const [skin, cloth]: [Tube[], Tube[]] =
		cut === 'none'
			? [[...HAND.slice(0, 2), own, [1.34, 0.187, 0.053, -0.052, 0.07]], []]
			: cut === 'short'
				? [
						[...HAND.slice(0, 2), own, [1.26, 0.187, 0.039, -0.04, 0.048]],
						[hem, muscle]
					]
				: [HAND, [cuff, elbow, muscle]];
	/** The muscle over the shoulder lies as its slope does, and all closes in the bone. */
	const closed = (rings: Ring[], right: boolean): Ring[] => {
		const slope = ([x, y, z]: V3): V3 => [x, y - 0.75 * (Math.abs(x) - 0.186), z];
		const points = rings.at(-1)!.points.map(slope);
		const bone: V3 = [mirror(BONE[0], right), BONE[1], BONE[2]];
		const end: Ring = {
			points: points.map(() => bone),
			holds: points.map(() => armHold(bone)),
			normals: points.map(() => [mirror(0.5, right), 0.85, 0])
		};
		return [...rings.slice(0, -1), { points, holds: points.map(armHold) }, end];
	};
	for (const right of [false, true]) {
		const arm = tube(skin, right, armHold, cut === 'none' ? 4 : 3);
		s.with(PAINT.skin).loft(cut === 'none' ? closed(arm, right) : arm);
		if (cloth.length) s.with(PAINT.top).loft(closed(tube(cloth, right, armHold), right));
	}
	return s;
}

const TEMPLES: Row = [1.66, 0.083, -0.1, 0.096];
/** Open at the top, where hair or a hat lies over it; bald ones get a crown of skin (cropped). */
export function smallSkull(): Shape {
	const rows: Row[] = [
		[1.46, 0.062, -0.05, 0.072],
		[1.56, 0.056, -0.092, 0.058],
		TEMPLES,
		[1.758, 0.036, -0.046, 0.058]
	];
	return new Shape().with(PAINT.skin).loft(rows.map((row) => ring(row, headHold, 0, 5)));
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
const CROWN: Ring[] = [
	round(0.07, -0.066, 0.086, 1.764, 1.768),
	{ points: Array(6).fill([0, 1.79, 0.012]) }
];

const HAT_LOW: Partial<Record<Hair, number>> = { beanie: 1.63, cap: 1.66, sunhat: 1.69 };

/** Hair round the head from `low` up, open over the face; `back` is how far it stands out behind. */
export function mane(s: Shape, low: number, back: number, wide: number, front: number): Shape {
	const loose = low < 1.57;
	return s.loft([
		round(wide, -0.09, back, low, front, loose ? 0.06 : 0.5),
		round(0.089, -0.097, Math.min(back, 0.113), 1.692, front + 0.02),
		...CROWN
	]);
}

/** Men who shave or crop it, or have lost it, have less than the others, or the bare crown. */
function cropped(s: Shape, style: string): Shape | undefined {
	const gone = style === 'receding' ? 0.018 : 0;
	if (style === 'shorn' || gone)
		return s.loft([
			round(0.08, -0.082 + gone, 0.102, 1.63, 1.722 + gone, 0.5),
			round(0.0715, -0.0905 + gone, 0.103, 1.712, 1.728 + gone, 0.3),
			round(0.03, -0.034 + gone, 0.05, 1.772, 1.772)
		]);
	if (style !== 'shaved' && style !== 'wreath') return undefined;
	if (style === 'wreath')
		s.loft([round(0.084, -0.05, 0.107, 1.625, 1.69, 0.55), round(0.08, -0.02, 0.105, 1.7, 1.7)]);
	const rows: Row[] = [TEMPLES, [1.742, 0.064, -0.076, 0.087], [1.772, 0, 0, 0.02]];
	return s.with(PAINT.skin).loft(rows.map((row) => ring(row, () => ON_HEAD, 0, 5)));
}

export function smallLocks(kind: Hair, style: string, low: number, back: number): Shape {
	const s = new Shape().with(PAINT.hair, ON_HEAD);
	const less = cropped(s, style);
	if (less) return less;
	const under = HAT_LOW[kind];
	const depth = Math.min(Math.max(back - 0.01, 0.106), 0.135);
	if (under) {
		// Long hair comes out from under a hat.
		if (low < 1.56)
			s.loft([
				round(0.094, -0.08, 0.112, low + 0.02, 1.7, 0.06),
				round(0.084, -0.08, 0.108, 1.7, 1.705)
			]);
		// Short hair shows between the hat and the neck.
		else
			s.loft([round(0.08, -0.07, 0.103, 1.612, 1.69, 0.7), round(0.081, -0.07, 0.105, 1.69, 1.7)]);
		s.with(PAINT.accent, ON_HEAD);
		mane(s, under, 0.112, 0.085, 1.69);
	} else if (kind === 'hood') mane(s.with(PAINT.top, ON_HEAD), low, 0.124, 0.112, 1.715);
	else if (kind === 'long' || kind === 'fringe')
		mane(s, Math.max(low + 0.02, 1.38), depth, 0.1, kind === 'fringe' ? 1.675 : 1.715);
	else mane(s, 1.592, 0.112, 0.085, 1.715);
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

const ROUND = [-0.034, 0, 0.034];
/** From one ear round the chin to the other, below the mouth in the middle, with a moustache. */
export function smallBeard(kind: 'short' | 'long' | 'round' | 'lip'): Shape {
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
	if (kind === 'round')
		s.loft(
			[
				ROUND.map((x): V3 => [x, 1.56, -0.096 + Math.abs(x) * 0.5]),
				ROUND.map((x): V3 => [x, 1.602, -0.104 + Math.abs(x) * 0.5])
			].map((points) => ({ points })),
			false
		);
	else if (kind !== 'lip')
		s.loft([row(1.622, 1.578, 1.555, -0.006), row(1.66, 1.632, 1.601, 0.004)], false);
	return s.quad(
		[-0.03, 1.613, -0.101],
		[0.03, 1.613, -0.101],
		[0.02, 1.627, -0.104],
		[-0.02, 1.627, -0.104]
	);
}

/** Two dark glasses and the bars to the ears, or of clear ones the upper rim. */
export function smallGlasses(dark: boolean): Shape {
	const s = new Shape().with(PAINT.black, ON_HEAD);
	const [low, high] = dark ? [1.638, 1.67] : [1.665, 1.67];
	for (const side of [-1, 1]) {
		const [x0, x1] = side < 0 ? [-0.057, -0.008] : [0.008, 0.057];
		s.quad([x1, low, -0.103], [x0, low, -0.103], [x0, high, -0.103], [x1, high, -0.103]);
		const bar: V3[] = [
			[side * 0.058, 1.662, -0.102],
			[side * 0.086, 1.662, -0.005],
			[side * 0.086, 1.667, -0.005],
			[side * 0.058, 1.667, -0.102]
		];
		if (side < 0) bar.reverse();
		s.quad(bar[0]!, bar[1]!, bar[2]!, bar[3]!);
	}
	return s;
}
