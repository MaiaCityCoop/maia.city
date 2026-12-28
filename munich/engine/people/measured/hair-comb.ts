// Which way hair runs over a head. Every cut has one sum that gives each place of the scalp a
// number across the strands and one along them. Strands are where the first number stays the same,
// so they can never cross, tear or end in the middle. The paint asks the same sum pixel by pixel
// (look/comb.glsl.ts), and the closed skins of hair follow it here.
import { cross, type V3 } from '../models/shape';
import type { Cut } from './hair-cuts';
import { HEART } from './hair-scalp';
import { dot, plus, soft, unit } from './hair-strip';

/** Metres round the head at which one turn is counted: strands there have the breadth they are told. */
export const ROUND = 0.09;
/** The ball on which strands are told apart, as large as a head is on average. */
export const BALL = 0.104;
/** Where the parting ends and the whorl begins, in metres behind the ears. */
export const PART_END = 0.045;
/** From here down hair at the sides has left the top of the head. */
export const TOP = 1.765;

/**
 * Hair is combed in planes through one line across the head, like the lines of longitude, or from
 * both sides of a parting. The line goes through (x, y, z) and rises by `up` for `back` metres
 * back. `swirl` winds strands round their beginning; `to` is 1 when they run along the line.
 */
export type Comb = {
	parted: boolean;
	x: number;
	y: number;
	z: number;
	/** Of a parting: how far strands drift back on their way over the top, and down the side. */
	up: number;
	back: number;
	swirl: number;
	to: 1 | -1;
};

/** From the whorl at the back of the crown to all sides. */
const WHORL: Comb = {
	...{ parted: false, x: 0.012, y: 1.66, z: 0, up: 0.897, back: 0.442 },
	...{ swirl: 0.13, to: -1 }
};
/** From the brows over the top to the nape. */
const BACK: Comb = {
	...{ parted: false, x: 0, y: 1.61, z: -0.0175, up: -0.496, back: 0.868 },
	...{ swirl: 0, to: 1 }
};
/** All of it runs together where it is tied. */
const tiedAt = (y: number, z: number): Comb => {
	const [rise, deep] = [y - 1.665, z + 0.1];
	const far = Math.hypot(rise, deep);
	return {
		...{ parted: false, x: 0, y: 1.665, z: -0.1, up: rise / far, back: deep / far },
		...{ swirl: 0, to: 1 }
	};
};
/** From both sides of a parting; `up` and `back` say how far strands drift back on their way. */
const parting =
	(up: number, back: number) =>
	(x: number): Comb => ({
		...{ parted: true, x, y: TOP, z: PART_END, up, back, swirl: 0, to: 1 }
	});
const aside = parting(0.4, 0.22);
const parted = parting(0.16, 0.05);

/**
 * All combs there are, as the paint counts them: every cut names one of these sixteen, and hair
 * under hats and thin hair share them. A cut parted at a new place takes the nearest.
 */
const TIES = [
	[1.7, 0.118],
	[1.742, 0.098],
	[1.635, 0.112]
] as const;
export const ASIDE = [-0.032, 0.02, 0.026, 0.03, 0.034] as const;
export const PARTED = [-0.026, -0.022, 0, 0.01, 0.024, 0.028] as const;
export const COMBS: readonly Comb[] = [
	WHORL,
	BACK,
	...TIES.map(([y, z]) => tiedAt(y, z)),
	...ASIDE.map((x) => aside(x)),
	...PARTED.map((x) => parted(x))
];

/** How hair lies, as the paint is told: long and smooth, short, in long waves, set in small ones, or
 * in curls. The number of a volume is that of its comb and so many times 16 of these. */
export const LIES = { long: 0, short: 1, waves: 2, perm: 3, curls: 4 } as const;
export const LIE = 16;

/** Closed skins of hair: the volume on the scalp, sheets that hang from it, and a knot. */
export const SKIN_OF = { volume: 0, sheet: 1, knot: 2 } as const;
/**
 * Hair that hangs is a sheet of columns, each as wide as so many turns of the comb: of long hair
 * from one temple round the back to the other, of a tail round itself, of a fringe across the
 * forehead. A column says its number, its kind and whether it is wavy.
 */
export const SHEETS = {
	hair: [
		{ columns: 24, reach: 0.46 },
		{ columns: 16, reach: 0.46 },
		{ columns: 8, reach: 0.46 }
	],
	tail: [
		{ columns: 14, reach: 0.12 },
		{ columns: 8, reach: 0.12 },
		{ columns: 5, reach: 0.12 }
	],
	fringe: [
		{ columns: 12, reach: 0.135 },
		{ columns: 8, reach: 0.135 },
		{ columns: 3, reach: 0.135 }
	]
} as const;
export type SheetKind = keyof typeof SHEETS;
/** All of them in one row, as the paint counts them. */
export const ALL_SHEETS = [...SHEETS.hair, ...SHEETS.tail, ...SHEETS.fringe];
export const sheetNumber = (kind: SheetKind, grade: number): number =>
	Object.keys(SHEETS).indexOf(kind) * 3 + grade;
/** Columns come first in the number of a sheet, then its kind, then whether it is wavy. */
export const SHEET = { kind: 26, wavy: 234 } as const;
/** Knots: their middle, their size, and the angle between two rounds of what is wound up. */
export const KNOTS = [
	{ y: 1.751, z: 0.118, size: 0.036 },
	{ y: 1.643, z: 0.13, size: 0.032 }
] as const;
export const COIL = 0.62;

const nearest = (list: readonly number[], x: number) =>
	list.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(list[best]! - x) ? i : best), 0);

/** The number of the comb a cut is combed with. */
export function combNumber({ flow, tie, part = 0 }: Cut): number {
	if (flow === 'ahead') return 0;
	if (flow === 'back') return 1;
	if (flow === 'tied')
		return (
			2 +
			nearest(
				TIES.map(([y]) => y),
				tie!.y
			)
		);
	const first = 2 + TIES.length;
	return flow === 'aside'
		? first + nearest(ASIDE, part)
		: first + ASIDE.length + nearest(PARTED, part);
}
export const combOf = (cut: Cut): Comb => COMBS[combNumber(cut)]!;

/** How the hair of a cut lies. */
export function liesOf(cut: Cut): number {
	if (cut.rings) return LIES.curls;
	if (cut.to || cut.tie) return cut.waves ? LIES.waves : LIES.long;
	return cut.waves ? LIES.perm : LIES.short;
}
/** The number the volume of a cut carries in its mark. */
export const combMark = (cut: Cut): number => combNumber(cut) + LIE * liesOf(cut);

/**
 * Turns across the strands, and metres along them. `side` is the side of the parting it grew on.
 * Only the way to a place counts, not how far out it lies: so strands run straight on over the flat
 * faces of a volume, and from one layer of hair to the next.
 */
export function strandAt(c: Comb, at: V3, side?: number): [number, number] {
	const out = unit([at[0] - HEART[0], at[1] - HEART[1], at[2] - HEART[2]]);
	const p = plus(HEART, out, BALL);
	return onBall(c, p, side ?? (Math.sign(p[0] - c.x) || 1));
}
function onBall(c: Comb, p: V3, side: number): [number, number] {
	if (c.parted) {
		const [x, back] = [p[0] - c.x, p[2] - c.z];
		const behind = back > 0;
		const far = behind ? Math.hypot(x, back) : Math.max(x * side, 0);
		const lean = behind ? x / (far || 1) : side;
		const drop = Math.max(c.y - p[1], 0);
		const base = behind
			? Math.atan2(x, back) * ROUND
			: side * ((Math.PI / 2) * ROUND - back + 0.6 * drop * soft(-0.02, -0.08, p[2]));
		const across = base + lean * (c.up * Math.min(far, 0.07) + c.back * drop);
		return [across / (2 * Math.PI * ROUND), far + drop];
	}
	const [x, y, z] = [p[0] - c.x, p[1] - c.y, p[2] - c.z];
	const [high, on] = [y * c.back - z * c.up, y * c.up + z * c.back];
	const round = Math.hypot(x, high);
	const turn = Math.atan2(x, high) / (2 * Math.PI) + c.swirl * Math.exp(-((round / 0.03) ** 2));
	return [turn, 0.1 * Math.atan2(round, -c.to * on)];
}

const STEP = 0.0015;
/**
 * Which way hair is combed at a place on a skin that faces `n`, as a way one metre long. With
 * `turn`, it leads back to that strand from wherever the way has strayed.
 */
export function strandWay(cut: Cut, p: V3, n: V3, side: number, turn?: number): V3 {
	const c = combOf(cut);
	if (c.parted && turn !== undefined && Math.abs(turn) < 0.25) {
		// Where a parting ends all strands begin in one point, and what lies round it says nothing yet:
		// asked there, half of them went aside and left a gap at the back of the head.
		const [x, back, a] = [p[0] - c.x, p[2] - c.z, turn * 2 * Math.PI];
		const out: V3 = [Math.sin(a), 0, Math.cos(a)];
		if (Math.hypot(x, back) < 0.012) return unit(plus(out, n, -dot(out, n)));
	}
	const across: number[] = [];
	const along: number[] = [];
	for (const k of [0, 1, 2]) {
		const at = (off: number): V3 => p.map((v, j) => (j === k ? v + off : v)) as unknown as V3;
		const [a, b] = [strandAt(c, at(-STEP), side), strandAt(c, at(STEP), side)];
		const more = b[0] - a[0];
		// Once round the head the count begins anew.
		across.push(more - Math.round(more));
		along.push(b[1] - a[1]);
	}
	const over = unit(across as unknown as V3);
	const way = unit(cross(n, over));
	const on: V3 = dot(way, along as unknown as V3) < 0 ? [-way[0], -way[1], -way[2]] : way;
	if (turn === undefined) return on;
	const off = turn - strandAt(c, p, side)[0];
	const metres = ((off - Math.round(off)) * 2 * STEP) / Math.hypot(...across);
	return unit(plus(on, over, Math.min(Math.max(metres / 0.012, -1), 1)));
}
