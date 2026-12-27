// What hands do, as bends of their joints. A grip follows from the thickness of what is held: every
// bone of a finger lies along the round thing, so a pole of any size is held as a hand would.
import { BENDS, type Fingers, newFingers } from '../figure';
import { HAND } from './measure';

const deg = (v: number) => (v * Math.PI) / 180;
/** Thumb: across, root, two joints. The others: aside, and their three joints. In degrees. */
type Row = readonly [number, number, number, number];
const hold = (...rows: readonly Row[]): Fingers => {
	const out = newFingers();
	rows.forEach((row, i) => {
		row.forEach((v, j) => {
			out[i * BENDS + j] = deg(v);
		});
	});
	return out;
};

export const HOLDS = {
	/** Hanging by itself: every finger a little more bent than the one before. */
	rest: hold([12, 8, 12, 14], [-3, 18, 24, 12], [0, 24, 28, 14], [2, 28, 31, 15], [6, 30, 32, 16]),
	flat: hold([-4, -4, -4, -6], [2, 1, 3, 1], [0, 1, 3, 1], [-2, 1, 3, 1], [-5, 1, 3, 1]),
	/** Fingers lie side by side on a thigh or a rail. */
	laid: hold([14, 2, 4, 6], [-5, 6, 12, 6], [0, 7, 13, 6], [4, 9, 13, 6], [10, 12, 14, 7]),
	spread: hold([-14, -8, -4, -8], [8, -4, 4, 2], [0, -4, 4, 2], [-6, -3, 5, 2], [-13, -2, 6, 3]),
	fist: hold(
		[44, 22, 34, 48],
		[-4, 82, 98, 58],
		[0, 86, 100, 60],
		[4, 88, 98, 58],
		[9, 86, 92, 56]
	),
	/** The first finger alone goes to the button. */
	point: hold([40, 20, 30, 38], [-1, 12, 14, 8], [0, 72, 92, 48], [4, 80, 94, 52], [9, 82, 88, 50]),
	/** A fist whose thumb stands up. */
	thumb: hold(
		[-30, -14, -10, -22],
		[-4, 84, 98, 58],
		[0, 87, 100, 60],
		[4, 89, 98, 58],
		[9, 87, 92, 56]
	)
} as const;
export type HoldName = keyof typeof HOLDS;

const most = [deg(88), deg(104), deg(66)] as const;
/** From the wrist's side of the palm to the first joints, as far as it lies on what is held. */
const PALM = 62;
/** Half the thickness of the palm and of a finger, in millimetres. */
export const DEEP = 13;
const FLESH = 7.6;

const THUMBS = [
	[6, 30, 0, 10, 60],
	[12, 8, 2, 10, 64],
	[17, -4, 4, 8, 62],
	[25, -8, 16, 26, 48],
	[40, -6, 22, 20, 30],
	[60, -10, 22, 10, 18]
] as const;
const OPEN = [6, 0, 6, 12] as const;
/** What is held lies a little slanted in a hand: radians, higher at the first finger. */
export const SLANT = 0.24;

/** Fingers closed around something round, `thick` its radius in millimetres; `close` 0 is open. */
export function grip(thick: number, close: number, out: Fingers): Fingers {
	const r = thick + FLESH;
	const half = (long: number) => Math.atan(long / 2 / r);
	for (let i = 1; i < 5; i++) {
		const { bones } = HAND[i]!;
		const far = [PALM, bones[0], bones[1], bones[2] * 1.15];
		out[i * BENDS] = deg([-3, 0, 3, 7][i - 1]!) * close;
		for (let j = 0; j < 3; j++) {
			const full = Math.min((half(far[j]!) + half(far[j + 1]!)) * (j ? 1 : 0.86), most[j]!);
			out[i * BENDS + 1 + j] = full * (0.18 + 0.82 * close);
		}
	}
	// The thumb comes round from the other side; its four bends were fitted to bars of six sizes.
	let i = 0;
	while (i < THUMBS.length - 2 && THUMBS[i + 1]![0] < thick) i++;
	const [a, b] = [THUMBS[i]!, THUMBS[i + 1]!];
	const t = Math.min(Math.max((thick - a[0]) / (b[0] - a[0]), 0), 1);
	for (let j = 0; j < 4; j++)
		out[j] = deg(a[j + 1]! + (b[j + 1]! - a[j + 1]!) * t) * close + deg(OPEN[j]!) * (1 - close);
	return out;
}

export function blend(a: Fingers, b: Fingers, t: number, out: Fingers): Fingers {
	for (let i = 0; i < out.length; i++) out[i] = a[i]! + (b[i]! - a[i]!) * t;
	return out;
}
