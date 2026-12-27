// Reads what people do from the table that the worker of a game has worked out, and lays it into a
// body whose bones then follow.
import type { Sitting } from '../../engine/play/boats/crew/body';

/** Texels of a thing's row: three of its matrix, one of colour. */
export const ROW = 4;
/** Numbers of one moment: see Moment in moments.ts. */
export const NUMBERS = 29;
/** Metres of a stride. */
export const STRIDE = { walk: 1.4, run: 2.3 } as const;
export type Reel = {
	clips: { first: number; count: number; long: number; round: boolean }[];
	rows: Float32Array;
};

/** The moment of a movement at a time; for a walk `t` counts strides. */
export function readAt({ clips, rows }: Reel, clip: number, t: number, out: Float64Array): void {
	const { first, count, long, round } = clips[clip]!;
	const u = t / long;
	const at = (round ? u - Math.floor(u) : Math.min(u, 1)) * count;
	const i = Math.min(Math.floor(at), count - 1);
	const [o, w] = [(first + i) * NUMBERS, at - i];
	for (let k = 0; k < NUMBERS; k++)
		out[k] = rows[o + k]! + (rows[o + NUMBERS + k]! - rows[o + k]!) * w;
}

/** Writes the numbers of a moment into a body of this height. */
export function lay(n: ArrayLike<number>, s: number, out: Sitting): void {
	[out.x, out.y, out.z] = [n[0]! * s, n[1]! * s, n[2]! * s];
	[out.face, out.lean, out.aside, out.twist] = [0, n[3]!, n[4]!, n[5]!];
	for (const i of [0, 1] as const) {
		const [hand, at, bar] = [out.hands[i], 6 + i * 3, 12 + i * 3];
		[hand.x, hand.y, hand.z] = [n[at]! * s, n[at + 1]! * s, n[at + 2]! * s];
		[hand.ux, hand.uy, hand.uz] = [n[bar]!, n[bar + 1]!, n[bar + 2]!];
		for (let k = 0; k < 3; k++) out.feet[i][k] = n[18 + i * 3 + k]! * s;
	}
	[out.toes, out.elbows, out.knees, out.turn, out.tilt] = [n[24]!, n[25]!, n[26]!, n[27]!, n[28]!];
}
