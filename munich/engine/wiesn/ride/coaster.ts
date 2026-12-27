// The roller coaster in numbers: out of its station up a chain to thirty metres, down in a bend,
// through three loops in a row along the lane, and home over hills and through a deep curve.
import type { V3 } from '../look/clay';
import { clamp, G } from './pace';
import { Rails } from './rails';

/** Metres over the ground at which its platform and the floor of a standing car lie. */
export const STATION = { x: 18.5, z: -20.4, long: 16, y: 1.9 } as const;
export const TOP = 30.6;
const CHAIN = 3.4;

/** How many times their own weight people feel at its foot, and on their heads at its top. */
type Weight = { most: number; least: number };
/** A loop as real ones are: wide below and tight on top, for it is bent so that one feels the same
 * weight all the way round. Told from its foot: ahead, up and to the side. */
export function loop(v0: number, { most, least }: Weight, shift: number): V3[] {
	const out: V3[] = [];
	let [x, y, a, s] = [0, 0, 0, 0];
	const ds = 0.1;
	while (a < Math.PI * 2 && s < 200) {
		// The weight grows on the first metres and goes again on the last.
		const over = (1 - Math.cos(a)) / 2;
		const feel = 1 + (most + (least - most) * over - 1) * Math.min(1, s / 7);
		const v2 = v0 * v0 - 2 * G * y;
		const bend = (G * (feel - Math.cos(a))) / v2;
		a += bend * ds;
		x += Math.cos(a) * ds;
		y += Math.sin(a) * ds;
		s += ds;
		out.push([x, y, 0]);
	}
	const lift = out[out.length - 1]![1];
	return out.map(([u, v], i) => {
		const t = (i + 1) / out.length;
		// Beside its own foot at the end, not through it.
		const beside = t * t * (3 - 2 * t) * shift;
		return [u, v - lift * t, beside];
	});
}

/** The pace each is made for, and what one weighs in it. */
export type Loop = { v: number; g: Weight };
export const LOOPS: readonly Loop[] = [
	{ v: 22.9, g: { most: 4.5, least: 2.7 } },
	{ v: 22.1, g: { most: 4.5, least: 2.8 } },
	{ v: 21.4, g: { most: 4.6, least: 2.9 } }
];
export const FOOT = 1.7;
/** Metres to the side by which a loop passes its own foot. */
export const BESIDE = 3;
/** Where the first one begins, and the line on which all stand. */
export const ROW = { x: -28.5, z: 11.6 } as const;

/** Half a round about (x, z), while the height goes from one to another: `eases` are the shares of
 * the way over which the slope begins and ends. */
function half(
	[x, z]: readonly [number, number],
	r: number,
	[from, sweep]: readonly [number, number],
	[low, high]: readonly [number, number],
	[off, on]: readonly [number, number]
): V3[] {
	const n = Math.ceil((r * Math.abs(sweep)) / 1.6);
	return Array.from({ length: n + 1 }, (_, i): V3 => {
		const t = i / n;
		const a = from + sweep * t;
		const steep = 1 / (1 - (off + on) / 2);
		const gone =
			t < off
				? (t * t) / (2 * off)
				: t > 1 - on
					? 1 - (off + on) / 2 - (1 - t) ** 2 / (2 * on) + 0
					: t - off / 2;
		return [
			x + Math.cos(a) * r,
			low + (high - low) * clamp(gone * steep, 0, 1),
			z + Math.sin(a) * r
		];
	});
}

/** The middle line in the ride's own frame: x along the lane, z towards it, y up. */
export function coasterLine(): V3[] {
	const { x: from, z: back, y } = STATION;
	const drop = (ROW.z - back) / 2;
	const line: V3[] = [
		[from, y, back],
		[from - 7, y, back],
		[from - 9.5, y + 0.7, back],
		[ROW.x + 4.6, TOP - 1.6, back]
	];
	line.push(
		...half([ROW.x, back + drop], drop, [-Math.PI / 2, -Math.PI], [TOP, FOOT], [0.16, 0.46])
	);
	let [x, z] = [ROW.x + 1.5, ROW.z];
	for (const { v, g } of LOOPS) {
		const ring = loop(v, g, BESIDE);
		for (let i = 0; i < ring.length; i += 8) {
			const [u, h, w] = ring[i]!;
			line.push([x + u, FOOT + h, z + w]);
		}
		x += ring[ring.length - 1]![0] + 0.8;
		z += BESIDE;
	}
	// Up round the southern end, back over a hill, round the northern one and home.
	line.push(...half([x + 1, z - 12.4], 12.4, [Math.PI / 2, -Math.PI], [FOOT, 14], [0.4, 0.3]));
	const end = z - 24.8;
	line.push(
		[x - 8, 12.6, end - 0.6],
		[x - 17, 8.4, end - 1],
		[2, 6.4, end - 1],
		[-9, 8.4, end - 0.6]
	);
	line.push(...half([-18, end + 6.4], 6.4, [-Math.PI / 2, -Math.PI], [9.6, 7.4], [0.3, 0.3]));
	line.push([-9, 6.4, end + 11.8], [0, 5.4, end + 8.8], [10, 4.4, end + 5.4], [19, 3.4, end + 4]);
	const home = (end + 4 - back) / 2;
	line.push(...half([from + 7, back + home], home, [Math.PI / 2, -Math.PI], [2.9, y], [0.3, 0.3]));
	return line;
}

/** A car has lost this much of its height after a metre: wheels, bearings and the wind. */
const RUBS = 0.012;
const DRAG = 0.00055;
/** The last metres in which brakes take the pace off it, and how hard: m/s². */
export const BRAKES = { from: 52, hard: 4.4 } as const;

export function coasterRails(): Rails {
	let over = false;
	return new Rails(coasterLine(), {
		step: 0.4,
		soft: 1.8,
		leans: 5,
		pace: (v, fall, step, p, s, long) => {
			if (s === 0) over = false;
			if (p.y > TOP - 0.9 && s < 110) over = true;
			// Off softly, up the chain, and over the top with what the chain gave.
			if (!over) return Math.min(Math.sqrt(2 * 1.1 * s + 0.0004), CHAIN);
			const free = Math.sqrt(
				Math.max(v * v + 2 * G * fall - 2 * (RUBS * G + DRAG * v * v) * step, 1)
			);
			const left = long - s;
			return Math.min(free, Math.sqrt(2 * BRAKES.hard * clamp(left, 0, 1e3) + 0.0004));
		}
	});
}
