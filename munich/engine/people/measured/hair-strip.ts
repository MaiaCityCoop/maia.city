// What tufts of hair are made of: the marks their paint is told by, and how a way through the air
// becomes a strip of triangles (hair-grow.ts finds the ways).
import { B } from '../motion/bones';
import { MARKS } from '../models/paint';
import { cross, type Hold, type Shape, type V3 } from '../models/shape';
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

/** Breadths a tuft can say it has, in metres: the paint needs one to know how many strands it has. */
export const WIDTHS = [0.008, 0.014, 0.024, 0.042] as const;

/** What a strip of measured hair says of itself: odd, so that no older hair is meant. */
export const STRAND = { own: 1, under: 2, width: 4, id: 16 } as const;

/** Below 495, or paint and mark together pass 1.9 and other shaders take it for cloth. */
export const IDS = 490;

/**
 * A single curl is marked as what hangs, with a column no curtain has: from CURLS on, 32 for each
 * of WIDTHS.
 */
export const CURLS = 64;

export type Root = {
	/** From the middle of the skull to where it grows. */
	way: V3;
	/** Its own number from 0 to IDS, its depth from 0 to 1, and how broad it is. */
	id: number;
	depth: number;
	wide: number;
	/** Metres from the line where hair begins. */
	inside: number;
	/** 0 to 0.15: how much of it is there at its root; long tufts would begin too far away. */
	starts?: number;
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

/** Which of WIDTHS is nearest above. */
const widthOf = (wide: number) => {
	let kind = 0;
	while (kind < 3 && WIDTHS[kind + 1]! < wide * 1.25) kind++;
	return kind;
};

/** The mark of a strip that is one curl. */
export const curlMark = (k: number, wide: number) =>
	(STRAND.own + STRAND.under + STRAND.width + STRAND.id * (CURLS + 32 * widthOf(wide) + (k % 32))) /
	MARKS;

/** Turns a way into a strip and adds it. */
export function strip(
	s: Shape,
	steps: readonly Step[],
	root: Root,
	twist: number,
	shade: (v: number, p: V3) => number,
	own?: number
): void {
	const last = steps.length - 1;
	if (last < 1) return;
	const kind = STRAND.width * widthOf(root.wide);
	const mark = own ?? (STRAND.own + kind + STRAND.id * (root.id % IDS)) / MARKS;
	const [c, d] = [Math.cos(twist), Math.sin(twist)];
	const starts = root.starts ?? 0;
	const rows = steps.map(({ p, n }, i) => {
		const [a, b] = [steps[Math.max(i - 1, 0)]!.p, steps[Math.min(i + 1, last)]!.p];
		const way = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
		const flat = unit(cross(way, n));
		const up = cross(flat, way);
		const v = i / last;
		// What starts in full view, at a parting, starts as a point.
		const first = starts ? 0.22 : 0.62;
		const grows = mix(first, 1, soft(0, starts ? 0.22 : 0.3, v));
		const half = (root.wide / 2) * grows * (1 - 0.45 * soft(0.5, 1, v));
		// It lies flat at the root and turns on its way.
		const turn = soft(0, 0.5, v);
		const across: V3 = unit(plus([flat[0], flat[1], flat[2]], up, (d / Math.max(c, 0.2)) * turn));
		// Light should run over a head of hair, not over each strip of it.
		const round = unit([p[0] - HEART[0], (p[1] - HEART[1]) * 0.9, p[2] - HEART[2]]);
		const out = unit(plus(plus(up, round, 0.8), across, 0));
		const hold = hangs(p);
		return [-1, 1].map((k) => {
			const n = unit(plus(out, across, 0.45 * k));
			const own = { paint: s.paint, hold, mark, shade: shade(v, p) };
			return {
				p: plus(p, across, half * k),
				n,
				...own,
				told: told(way, n, k < 0 ? 0 : 1, mix(starts, 1, v))
			};
		});
	});
	for (let i = 0; i < last; i++) {
		const [[a, b], [e, f]] = [rows[i]!, rows[i + 1]!] as [(typeof rows)[0], (typeof rows)[0]];
		s.corners.push(a!, b!, f!, a!, f!, e!);
	}
}
