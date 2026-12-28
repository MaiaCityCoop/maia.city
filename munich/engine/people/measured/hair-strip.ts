// What tufts of hair are made of: the marks their paint is told by, and how a way through the air
// becomes a strip of triangles (hair-grow.ts finds the ways).
import { B } from '../motion/bones';
import { MARKS } from '../models/paint';
import { cross, type Hold, type Shape, type V3 } from '../models/shape';
import { chance } from '../random';
import { cardCode, type Lock, TONES } from './hair-locks';
import { HEART } from './hair-scalp';

export const soft = (from: number, to: number, v: number) => {
	const t = Math.min(Math.max((v - from) / (to - from), 0), 1);
	return t * t * (3 - 2 * t);
};

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** As in models/shape.ts, but quick: a cut asks for it a hundred thousand times. */
export const unit = ([x, y, z]: V3): V3 => {
	const far = Math.sqrt(x * x + y * y + z * z) || 1;
	return [x / far, y / far, z / far];
};

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** a + b * k */
export const plus = (a: V3, b: V3, k: number): V3 => [
	a[0] + b[0] * k,
	a[1] + b[1] * k,
	a[2] + b[2] * k
];

/** Hair that has left the head goes along with the shoulders it lies on. */
export const hangs = ([, y]: V3): Hold => [
	B.head,
	B.chest,
	Math.min(Math.max((1.55 - y) / 0.13, 0), 0.85)
];

/** Breadths a tuft of a beard can say it has, in metres: its paint needs one to know how many hairs. */
export const WIDTHS = [0.008, 0.014, 0.024, 0.042] as const;

/** What the ground under all cards says of itself, and a tuft of a beard: odd, or older hair is meant. */
export const STRAND = { own: 1, under: 2, width: 4, id: 16 } as const;

/** Below 495, or paint and mark together pass 1.9 and other shaders take it for cloth. */
export const IDS = 490;

/** Numbers from here on are hair that is tied: it begins at its band and not on the scalp. */
export const TIED = 400;

export type Root = {
	/** From the middle of the skull to where it grows. */
	way: V3;
	/** Its own number, its depth from 0 to 1, and how broad it is. */
	id: number;
	depth: number;
	wide: number;
	/** Metres from the line where hair begins. */
	inside: number;
	/** The painted lock its card shows. */
	lock: Lock;
	/** Single hairs that stand off the others. */
	free?: boolean;
	/** It leaves the head and hangs. */
	falls?: boolean;
};

export type Step = { p: V3; n: V3 };

/**
 * Which way hair runs at a corner, as a sixty-fourth of a turn round the way out, counted from
 * level; \`right\` says which edge of a strip it is. Both go into one of the two told numbers.
 */
export function told(way: V3, n: V3, right: number, v: number): readonly [number, number] {
	const level = unit(cross([0, 1, 0], n));
	const turn = Math.atan2(dot(way, cross(n, level)), dot(way, level)) / (Math.PI * 2);
	return [(right * 64 + (Math.round((turn + 1) * 64) % 64)) / 127, v];
}

/** Turns a way into a card and adds it; `twist` says how far it is turned out of the head, in radians. */
export function strip(
	s: Shape,
	steps: readonly Step[],
	root: Root,
	twist: number | ((p: V3) => number),
	shade: (v: number, p: V3) => number
): void {
	const last = steps.length - 1;
	if (last < 1) return;
	const tone = root.id < TIED ? root.id % TONES.free : TONES.free + (root.id % 20);
	const mark = cardCode(root.lock, tone) / MARKS;
	// Every other card shows its lock from the other side.
	const swapped = chance(root.id + 1, 29) < 0.5 ? 1 : 0;
	const rows = steps.map(({ p, n }, i) => {
		const [a, b] = [steps[Math.max(i - 1, 0)]!.p, steps[Math.min(i + 1, last)]!.p];
		const way = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
		const flat = unit(cross(way, n));
		const up = cross(flat, way);
		const v = i / last;
		const half = (root.wide / 2) * mix(0.72, 1, soft(0, 0.4, v));
		// It lies flat at the root and turns on its way.
		const lean = Math.tan(typeof twist === 'number' ? twist : twist(p));
		const across = unit(plus(flat, up, lean * soft(0, 0.5, v)));
		// Light should run over a head of hair, not over each card of it. What hangs down from it
		// looks out level, as the sheet under it does, and not at the ground.
		const above = Math.max((p[1] - HEART[1]) * 0.9, root.falls ? -0.02 : -1);
		const round = unit([p[0] - HEART[0], above, p[2] - HEART[2]]);
		const out = unit(plus(plus(n, round, 1.5), up, 0.12));
		const hold = hangs(p);
		return [-1, 1].map((k) => {
			const m = unit(plus(out, across, 0.16 * k));
			const own = { paint: s.paint, hold, mark, shade: shade(v, p) };
			const side = k < 0 ? swapped : 1 - swapped;
			return { p: plus(p, across, half * k), n: m, ...own, told: told(way, m, side, v) };
		});
	});
	for (let i = 0; i < last; i++) {
		const [[a, b], [e, f]] = [rows[i]!, rows[i + 1]!] as [(typeof rows)[0], (typeof rows)[0]];
		s.corners.push(a!, b!, f!, a!, f!, e!);
	}
}
