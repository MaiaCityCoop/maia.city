// What stands and lies between the columns of the Monopteros: a floor of cut slabs in rings, and in
// its middle the round stone that names the three who made the park and the temple.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { lathe } from '../../landmarks/kit/shapes';
import { dim, skin } from '../../landmarks/kit/skins';

const PALE = skin('plain', 0xcfc5ae);
/** The stone's foot, the widest there is of it, and its height. */
export const STONE = { r: 0.68, high: 1.22 } as const;
const DRUM = 0.54;

/** Capitals as they are cut into stone: strokes on a field one wide and one high. */
const LETTERS: Record<string, readonly (readonly [number, number, number, number])[]> = {
	A: [
		[0.05, 0, 0.5, 1],
		[0.5, 1, 0.95, 0],
		[0.24, 0.36, 0.76, 0.36]
	],
	C: [
		[0.9, 0.86, 0.6, 1],
		[0.6, 1, 0.24, 0.88],
		[0.24, 0.88, 0.08, 0.5],
		[0.08, 0.5, 0.24, 0.12],
		[0.24, 0.12, 0.6, 0],
		[0.6, 0, 0.9, 0.14]
	],
	D: [
		[0.12, 0, 0.12, 1],
		[0.12, 1, 0.55, 1],
		[0.55, 1, 0.92, 0.7],
		[0.92, 0.7, 0.92, 0.3],
		[0.92, 0.3, 0.55, 0],
		[0.55, 0, 0.12, 0]
	],
	E: [
		[0.2, 0, 0.2, 1],
		[0.2, 1, 0.8, 1],
		[0.2, 0.52, 0.68, 0.52],
		[0.2, 0, 0.8, 0]
	],
	G: [
		[0.9, 0.86, 0.6, 1],
		[0.6, 1, 0.24, 0.88],
		[0.24, 0.88, 0.08, 0.5],
		[0.08, 0.5, 0.24, 0.12],
		[0.24, 0.12, 0.6, 0],
		[0.6, 0, 0.88, 0.1],
		[0.88, 0.1, 0.88, 0.42],
		[0.88, 0.42, 0.62, 0.42]
	],
	H: [
		[0.12, 0, 0.12, 1],
		[0.88, 0, 0.88, 1],
		[0.12, 0.52, 0.88, 0.52]
	],
	I: [[0.5, 0, 0.5, 1]],
	L: [
		[0.24, 1, 0.24, 0],
		[0.24, 0, 0.8, 0]
	],
	M: [
		[0.06, 0, 0.16, 1],
		[0.16, 1, 0.5, 0.2],
		[0.5, 0.2, 0.84, 1],
		[0.84, 1, 0.94, 0]
	],
	N: [
		[0.12, 0, 0.12, 1],
		[0.12, 1, 0.88, 0],
		[0.88, 0, 0.88, 1]
	],
	O: [
		[0.5, 1, 0.14, 0.78],
		[0.14, 0.78, 0.14, 0.22],
		[0.14, 0.22, 0.5, 0],
		[0.5, 0, 0.86, 0.22],
		[0.86, 0.22, 0.86, 0.78],
		[0.86, 0.78, 0.5, 1]
	],
	R: [
		[0.2, 0, 0.2, 1],
		[0.2, 1, 0.66, 0.98],
		[0.66, 0.98, 0.78, 0.76],
		[0.78, 0.76, 0.62, 0.52],
		[0.62, 0.52, 0.2, 0.5],
		[0.5, 0.5, 0.84, 0]
	],
	T: [
		[0.5, 0, 0.5, 1],
		[0.1, 1, 0.9, 1]
	],
	V: [
		[0.06, 1, 0.5, 0],
		[0.5, 0, 0.94, 1]
	],
	W: [
		[0.02, 1, 0.26, 0],
		[0.26, 0, 0.5, 0.8],
		[0.5, 0.8, 0.74, 0],
		[0.74, 0, 0.98, 1]
	],
	X: [
		[0.12, 0, 0.88, 1],
		[0.12, 1, 0.88, 0]
	]
};
const WORDS = ['CARL THEODOR', 'MAXIMILIAN I', 'LVDWIG I', 'MDCCCXXXVII'] as const;

/** A line of capitals round the drum, its middle at the turn `a`; the cuts lie in shadow. */
function line(c: Clay, words: string, y: number, high: number, a: number): void {
	const [step, cut] = [high * 0.98, high * 0.075];
	const r = DRUM + 0.0025;
	const ink = dim(PALE, 0.34);
	[...words].forEach((letter, n) => {
		const from = (n - words.length / 2 + 0.12) * step;
		for (const [x0, y0, x1, y1] of LETTERS[letter] ?? []) {
			const [dx, dy] = [(x1 - x0) * 0.76 * step, (y1 - y0) * high];
			const l = Math.hypot(dx, dy);
			const [px, py] = [(-dy / l) * cut, (dx / l) * cut];
			const at = (x: number, up: number): V3 => {
				const turn = a - x / DRUM;
				return [Math.cos(turn) * r, y + up, Math.sin(turn) * r];
			};
			const [ax, ay] = [from + x0 * 0.76 * step, y0 * high];
			c.flat(
				[
					at(ax - px, ay - py),
					at(ax + dx - px, ay + dy - py),
					at(ax + dx + px, ay + dy + py),
					at(ax + px, ay + py)
				],
				ink
			);
		}
	});
}

/** A round stone with a foot and a lid, written on towards the two sides people come from. */
export function altar(c: Clay, floor: number): void {
	const { r, high } = STONE;
	const profile: V2[] = [
		[r, 0],
		[r, 0.13],
		[r - 0.02, 0.15],
		[r - 0.03, 0.18],
		[r - 0.09, 0.23],
		[DRUM + 0.03, 0.26],
		[DRUM, 0.29],
		[DRUM, high - 0.26],
		[DRUM + 0.025, high - 0.23],
		[DRUM + 0.02, high - 0.19],
		[DRUM + 0.08, high - 0.13],
		[r - 0.03, high - 0.11],
		[r - 0.03, high - 0.03],
		[r - 0.05, high],
		[0, high + 0.012]
	];
	lathe(
		c,
		profile.map(([x, y]): V2 => [x, floor + y]),
		PALE,
		{ sides: c.detail ? 48 : 12 }
	);
	if (!c.detail) return;
	for (const a of [Math.PI * 0.8, Math.PI * -0.2])
		WORDS.forEach((words, n) => line(c, words, floor + high - 0.4 - n * 0.125, 0.072, a));
}

/** Rings of slabs, each slab a tone of its own, with a joint one can feel under a shoe. */
export function slabs(c: Clay, floor: number, edge: number): void {
	const rings = [0.5, 1.7, 2.95, 4.2, edge - 0.02];
	const joint = 0.007;
	for (let i = 0; i + 1 < rings.length; i++) {
		const [r0, r1] = [rings[i]! + joint, rings[i + 1]! - joint];
		const n = [10, 16, 24, 30][i]!;
		for (let k = 0; k < n; k++) {
			const tone = 0.8 + 0.17 * (((k * 7 + i * 5) % 11) / 10);
			const parts = 3;
			for (let j = 0; j < parts; j++) {
				const at = (r: number, part: number): V3 => {
					const gap = part === 0 ? joint / r : part === parts ? -joint / r : 0;
					const a = ((k + (i % 2) * 0.5 + part / parts) / n) * Math.PI * 2 + gap;
					return [Math.cos(a) * r, floor, Math.sin(a) * r];
				};
				c.flat([at(r0, j), at(r0, j + 1), at(r1, j + 1), at(r1, j)], dim(PALE, tone));
			}
		}
	}
}
