// Surfboards for a river: short, wide, bent up at both ends, thin at the rails. A board lies in its
// own frame with its deck up and its nose to the north; whoever holds it turns it as a whole.
import { type Mesh, soft, THING } from './grow';
import { PAINT } from './paint';
import type { V3 } from './skeleton';

export type Cut = {
	/** Metres: length, width, thickness. */
	long: number;
	wide: number;
	thick: number;
	/** Widest point and tail's width as shares; 0 is the tail, 1 the nose. */
	middle: number;
	tail: number;
	/** 2 a round nose, 1.2 a sharp one. */
	nose: number;
	/** Metres the nose and the tail are bent up. */
	rocker: readonly [number, number];
	fins: boolean;
};
export const CUTS = {
	short: {
		...{ long: 1.8, wide: 0.49, thick: 0.062, middle: 0.52, tail: 0.62 },
		...{ nose: 1.45, rocker: [0.13, 0.055], fins: true }
	},
	fish: {
		...{ long: 1.66, wide: 0.53, thick: 0.064, middle: 0.53, tail: 0.7 },
		...{ nose: 1.75, rocker: [0.11, 0.045], fins: true }
	},
	soft: {
		...{ long: 2.02, wide: 0.57, thick: 0.078, middle: 0.52, tail: 0.66 },
		...{ nose: 2.1, rocker: [0.14, 0.04], fins: true }
	}
} satisfies Record<string, Cut>;

/** Half the width and the height of the middle of the board at a share of its length. */
export function outline(c: Cut, t: number): [half: number, rise: number, thick: number] {
	const ahead = (t - c.middle) / (1 - c.middle);
	const back = (c.middle - t) / c.middle;
	const half =
		t > c.middle
			? (Math.max(1 - ahead ** 2.3, 0) ** (1 / c.nose) * c.wide) / 2
			: ((1 - (1 - c.tail) * back ** 2.3) * c.wide) / 2;
	const rise = t > c.middle ? c.rocker[0] * ahead ** 2.6 : c.rocker[1] * back ** 2.2;
	const thick = c.thick * (0.28 + 0.72 * soft(0, 0.3, t) * soft(1, 0.72, t));
	return [half, rise, thick];
}

const ROWS = 21;
const ROUND = 16;
export function board(m: Mesh, c: Cut): void {
	let first = -1;
	const at = (t: number, i: number): V3 => {
		const [half, rise, thick] = outline(c, t);
		// Round the way a skin is woven, or one would look at the inside of the other half.
		const a = (i / -ROUND) * Math.PI * 2;
		const [s, k] = [Math.sin(a), Math.cos(a)];
		// The deck is domed, the bottom nearly flat with a hollow; the rail lies low.
		const x = Math.sign(s) * Math.abs(s) ** 0.72 * half;
		const flat = Math.abs(k) ** 0.8;
		const y = k > 0 ? flat * thick * 0.62 : -flat * thick * 0.38 + 0.004 * (1 - Math.abs(s));
		return [x, rise + y, (0.5 - t) * c.long];
	};
	for (let r = 0; r < ROWS; r++) {
		// Rows stand closer where the outline turns.
		const u = (r / (ROWS - 1)) * 0.996;
		const t = 0.45 * u + 0.55 * 0.498 * (1 - Math.cos(Math.PI * u));
		for (let i = 0; i < ROUND; i++) {
			const e = 0.004;
			const [a, b] = [at(t, i - 0.2), at(t, i + 0.2)];
			const [d, f] = [at(Math.max(t - e, 0), i), at(Math.min(t + e, 1), i)];
			const [u1, u2] = [b.map((v, q) => v - a[q]!), f.map((v, q) => v - d[q]!)] as [
				number[],
				number[]
			];
			const n: V3 = [
				u2[1]! * u1[2]! - u2[2]! * u1[1]!,
				u2[2]! * u1[0]! - u2[0]! * u1[2]!,
				u2[0]! * u1[1]! - u2[1]! * u1[0]!
			];
			const l = Math.hypot(...n) || 1;
			const id = m.put(at(t, i), [n[0] / l, n[1] / l, n[2] / l], THING, PAINT.board, t * 100);
			if (first < 0) first = id;
		}
	}
	m.weave(first, ROWS, ROUND, 2, true, [1, 1, 2]);
	// The tail is cut off square, and the last hand's breadth of the nose is closed.
	for (const t of [0, 0.996])
		m.sheet(
			Array.from({ length: ROUND }, (_, i) => at(t, i)),
			THING,
			PAINT.board
		);
	if (c.fins) fins(m, c);
}

function fins(m: Mesh, c: Cut): void {
	const fin = (x: number, z: number, high: number, toe: number) => {
		const [, rise, thick] = outline(c, 0.5 - z / c.long);
		const y = rise - thick * 0.34;
		const p = (back: number, down: number): V3 => [x + toe * back, y - down * high, z + back];
		const edge = [
			p(-0.045, 0),
			p(-0.02, 0.55),
			p(0.03, 0.95),
			p(0.052, 1),
			p(0.05, 0.6),
			p(0.045, 0)
		];
		m.sheet(edge, THING, PAINT.dark);
	};
	const end = c.long / 2;
	fin(0, end - 0.1, 0.085, 0);
	for (const s of [-1, 1]) fin(s * c.wide * 0.33, end - 0.29, 0.08, s * 0.08);
}
