// Grows one cut: every tuft is a curved strip that starts on the scalp, follows the comb, falls,
// and lies on head, neck and shoulders. The paint in look/strands.glsl.ts cuts it into strands.
import { B } from '../motion/bones';
import { MARKS } from '../models/paint';
import { cross, type Hold, type Shape, type V3 } from '../models/shape';
import { chance } from '../random';
import type { Cut } from './hair-cuts';
import { HEART, type Skull } from './hair-scalp';

export const soft = (from: number, to: number, v: number) => {
	const t = Math.min(Math.max((v - from) / (to - from), 0), 1);
	return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** As in models/shape.ts, but quick: a cut asks for it a hundred thousand times. */
const unit = ([x, y, z]: V3): V3 => {
	const far = Math.sqrt(x * x + y * y + z * z) || 1;
	return [x / far, y / far, z / far];
};
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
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
/**
 * Metres from the line where hair begins in which the under layer grows from nothing to closed, and
 * over how many the skin itself turns from bare to hair.
 */
export const EDGE = { from: 0.001, to: 0.016, skin: 0.0165 } as const;

/** The middle of the whorl at the back of the crown. */
const WHORL: V3 = [0.012, 1.762, 0.05];

/** Which way hair is combed at a place; `side` is the side of the parting it grew on. */
export function combed(cut: Cut, p: V3, n: V3, side: number): V3 {
	const from: V3 = [p[0] - WHORL[0], p[1] - WHORL[1], p[2] - WHORL[2]];
	const top = soft(0.45, 0.85, n[1]);
	const flank = Math.abs(n[0]);
	const back = soft(0.02, 0.07, p[2]);
	if (cut.flow === 'tied') {
		const { y, z } = cut.tie!;
		return [-p[0], y - p[1], z + 0.02 - p[2]];
	}
	if (cut.flow === 'back')
		return [from[0] * 4 * (1 - flank), mix(-0.8, 0, top) - 0.6 * back, mix(1, 0.15, back)];
	if (cut.flow === 'aside') {
		const over = -Math.sign(cut.part ?? 1) === side ? 1 : 0.25;
		return [
			side * mix(0.1, 1, top) * over,
			mix(-1, -0.15, top),
			mix(-0.45, 0.5, soft(-0.05, 0.03, p[2])) * mix(0.8, 1, top)
		];
	}
	if (cut.flow === 'parted') {
		// From the parting to the sides and back; at the temples out of the face.
		const ahead = soft(-0.02, -0.06, p[2]);
		return [
			side * mix(0.05, 1, top) * (1 - 0.2 * ahead) * (1 - 0.92 * back),
			mix(-1, -0.12, top) * (1 - 0.5 * ahead),
			mix(-0.04, 0.22, top) + 0.05 * ahead + 0.7 * back * top
		];
	}
	const way: V3 = [from[0], from[1] * 0.6 - 0.02, from[2]];
	const far = Math.hypot(...way) || 1;
	return [way[0] / far, way[1] / far - 0.3 * flank, way[2] / far + 0.55 * flank * (1 - back)];
}

/** How far hair may stand off at a place: more on top, nothing at the edge it grows from. */
export function height(cut: Cut, p: V3, n: V3): number {
	const top = soft(0.3, 0.97, n[1]);
	const own =
		1 +
		0.16 * Math.sin(p[0] * 41 + p[2] * 57 + cut.high * 900) +
		0.1 * Math.sin(p[2] * 90 - p[1] * 71);
	return mix(cut.beside, cut.high, top) * own;
}

/** Long hair from further down lies under what falls from above. */
export const layered = (cut: Cut, p: V3) => (cut.to ? mix(0.42, 1, soft(1.64, 1.765, p[1])) : 1);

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

/** Close above the forehead and the temples hair lies lower, and short hair at every edge. */
function close(cut: Cut, skull: Skull, p: V3): number {
	if (cut.to ? p[2] > 0.03 || p[1] < 1.69 : p[1] < 1.56) return cut.to ? 1 : 0.25;
	const field = skull.above(p);
	return cut.to ? 0.45 + 0.55 * soft(0.5, 0.86, field) : 0.25 + 0.75 * soft(0.48, 0.72, field);
}

/** a + b * k, one metre long. */
const lean = (a: V3, b: V3, k: number): V3 => {
	const [x, y, z] = [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
	const far = Math.sqrt(x * x + y * y + z * z) || 1;
	return [x / far, y / far, z / far];
};
const within = (low: number, high: number, v: number) => Math.min(Math.max(v, low), high);

/** What stays the same along one tuft. */
type Tuft = {
	cut: Cut;
	skull: Skull;
	start: V3;
	side: number;
	/** Its hair falls over the forehead; it is long and hangs; it is cropped. */
	front: boolean;
	falls: boolean;
	cropped: boolean;
	/** 0 to 1: how high it lies among the others. */
	layer: number;
	/** Metres of one step, how many, how far it is turned aside, and a number of its own. */
	step: number;
	many: number;
	turned: number;
	phase: number;
	/** The height at which it ends, and the scalp field at which cropped hair does. */
	end: number;
	over: number;
};

function plan(cut: Cut, skull: Skull, root: Root, start: V3, up: number): Tuft {
	const r = (salt: number) => chance(root.id + 1, salt) * 2 - 1;
	const top = soft(0.42, 0.78, up);
	const nape = soft(1.64, 1.6, start[1]) * soft(0.02, 0.05, start[2]);
	const front = !!cut.fringe && start[2] < -0.03 && start[1] > 1.715;
	const falls = !!cut.to && !front;
	const thin = cut.to ? 1 : 0.45 + 0.55 * soft(0, 0.022, root.inside);
	let long = mix(mix(cut.side, cut.nape, nape), cut.top, top) * (0.86 + 0.2 * r(1)) * thin;
	if (cut.to) long = (start[1] - cut.to) * 1.05 + 0.06 * top;
	if (front) long = cut.fringe! + Math.max(start[2] + 0.077, 0) * 1.1 + 0.007 * r(2);
	// Hair cut short is drawn as tufts that lie one after the other, or it would be scales.
	const cropped = !cut.to && !cut.tie && long < 0.034;
	if (cropped) long = mix(0.034, long, 0.3);
	// The same way in every grade, or a head would change its shape as one comes nearer.
	const many = falls ? 30 : cut.tie ? 18 : 11;
	return {
		...{ cut, skull, start, front, falls, many, cropped: cropped && !top },
		side: Math.sign(start[0] - (cut.part ?? 0)) || 1,
		// Nothing stands so far off long hair that one sees the sky below it.
		layer: (cut.to ? 0.2 + 0.7 * root.depth : root.depth) * layered(cut, start),
		step: long / many,
		turned: cut.wild * r(3) * 0.9,
		phase: 3 * r(5) + 25 * root.way[0],
		end: (cut.to ?? 0) + 0.012 * r(4) + 0.02 * soft(0.03, -0.05, start[2]),
		over: 0.5 - (0.002 + 0.35 * mix(cut.side, cut.nape, nape)) / 0.12
	};
}

/** Where it wants to go: on the skull the comb leads, further on weight does. */
function wanted(t: Tuft, p: V3, n: V3, i: number): V3 {
	const { cut, front, falls, side, start } = t;
	let comb = front ? ([p[0] * 0.8, -0.5, -0.8] as V3) : combed(cut, p, n, side);
	if (cut.tucked && p[1] < 1.71 && p[2] < 0.05 && Math.abs(p[0]) > 0.045) comb = [0, -0.35, 1];
	comb = lean(comb, cross(n, comb), t.turned * (1 - 0.4 * (i / t.many)));
	if (!falls && !front) return comb;
	const s = i * t.step;
	const free = front ? soft(0.01, 0.05, s) : soft(1.69, 1.63, p[1]);
	if (!free) return comb;
	const sways = 0.04 * Math.sin(t.phase + s * 30);
	const goal: [number, number, number] = [sways, -1, sways];
	if (cut.to && p[1] < 1.63) {
		// Only what lies on top of a shoulder slides; over its edge weight leads again.
		const low = soft(1.56, 1.49, p[1]) * soft(0.4, 0.75, n[1]);
		// What grows before the ears falls before the shoulders, the rest behind them.
		const near = soft(1.66, 1.5, p[1]);
		const before = start[2] < 0;
		// Each to a place of its own, or they would meet in a rope.
		const own = 0.5 + 0.5 * Math.sin(t.phase * 3.1);
		const inward = side * Math.min(Math.abs(p[0]), 0.058 + 0.036 * own) - p[0];
		const ahead = -0.048 - 0.03 * own;
		goal[0] += near * within(-1, 1, inward * 10) - 4 * low * p[0];
		goal[2] += low * (start[2] < 0.012 ? -1.2 : 1);
		goal[2] += near * within(before ? -1.3 : 0, 1.3, ((before ? ahead : 0.06) - p[2]) * 11);
	}
	return [mix(comb[0], goal[0], free), mix(comb[1], goal[1], free), mix(comb[2], goal[2], free)];
}

/** Lays a step on what is under it: never inside, and not far off where hair lies. */
function laid(t: Tuft, p: V3, { d, n }: { d: number; n: V3 }, s: number): V3 {
	const { cut, front, falls } = t;
	const rises = 1 - Math.exp(-s / (cut.to ? 0.017 : 0.012));
	// Beside a parting it lies flat before it rises.
	const by = cut.part === undefined || front ? 1 : soft(0, 0.05, Math.abs(p[0] - cut.part));
	const pressed = cut.to ? 0.08 : 0.3;
	const flat = mix(1, pressed + (1 - pressed) * by, soft(0.4, 0.75, n[1]));
	// Over an ear a strip needs room for its breadth as well.
	const least = falls ? 0.0012 + 0.004 * soft(1.7, 1.66, p[1]) : 0.0012;
	const want = least + height(cut, p, n) * t.layer * rises * close(cut, t.skull, p) * flat;
	if (d < want) return plus(p, n, want - d);
	if (front) return plus(p, n, (want * 0.6 - d) * 0.28);
	if (p[1] > 1.655 || !cut.to) return plus(p, n, (want - d) * 0.75);
	return plus(p, n, (want - d) * (p[1] < 1.5 ? 0.17 : 0.045));
}

/** One tuft's way from the scalp to its tip. */
export function path(cut: Cut, skull: Skull, root: Root, steps: number): Step[] {
	const start = skull.over(root.way, 0.0004);
	let { n } = skull.outside(start, false);
	const t = plan(cut, skull, root, start, n[1]);
	const { front, falls, step } = t;
	const first: V3 = front ? [start[0] * 0.8, -0.25, -0.9] : combed(cut, start, n, t.side);
	let way = lean(first, n, cut.to || cut.tie ? 0.3 : (cut.rise ?? 0.4));
	let p = start;
	// Only hair that is long enough goes over an ear.
	const ears = !cut.tucked && (!!cut.to || cut.side > 0.044);
	const out: Step[] = [{ p, n }];
	for (let i = 1; i <= t.many * (falls ? 1.3 : 1); i++) {
		way = lean(way, wanted(t, p, n, i), front ? 0.34 : cut.to ? 0.42 : 0.52);
		const next = plus(p, way, step);
		const at = skull.outside(next, ears);
		n = lean(n, at.n, 0.8);
		const on = laid(t, next, at, i * step);
		// What it lies on turns it aside, but it does not fly on that way.
		way = lean(way, unit([on[0] - p[0], on[1] - p[1], on[2] - p[2]]), 1.1);
		p = on;
		out.push({ p, n });
		if (t.cropped && skull.above(p) < t.over) break;
		// Hair that would come to lie on top of a shoulder ends there.
		if (falls && (p[1] < t.end || (p[1] < 1.53 && Math.abs(p[0]) > 0.108))) break;
	}
	smooth(out);
	return even(cut.curl ? curled(cut, out, t.phase) : out, steps, falls);
}

/** A curl lies over the others as a small bowed patch; the paint winds its strands to a ring. */
export function ring(cut: Cut, skull: Skull, root: Root): Step[] {
	const r = (salt: number) => chance(root.id + 1, salt) * 2 - 1;
	const start = skull.over(root.way, 0.0004);
	const { n } = skull.outside(start, false);
	const far = 0.003 + height(cut, start, n) * root.depth * close(cut, skull, start);
	const size = root.wide / 2;
	// Two ways along the scalp, both tilted out of it, less where it lies close.
	const free = Math.min(far / 0.014, 1);
	const a = unit(plus(cross(n, unit([r(2), 0.3, r(3)])), n, 0.5 * free * r(4)));
	const tilted = unit(plus(n, cross(n, a), 0.45 * free * r(5)));
	const out = unit(plus(tilted, a, -(tilted[0] * a[0] + tilted[1] * a[1] + tilted[2] * a[2])));
	const b = cross(a, out);
	return [-1, 0, 1].map((k) => {
		const p = plus(plus(start, n, far + (k ? 0 : size * 0.35)), a, k * size);
		// Both its edges have to clear the skin, not only its middle.
		const d = Math.min(...[-size, 0, size].map((e) => skull.outside(plus(p, b, e), false).d));
		return { p: d < 0.002 ? plus(p, n, 0.002 - d) : p, n: unit(plus(out, a, 0.4 * k)) };
	});
}

/** Takes the corners out of a way; its root stays. */
function smooth(way: Step[]): void {
	const at = new Float64Array(way.length * 3);
	way.forEach(({ p }, i) => at.set(p, i * 3));
	const passes = way.length > 20 ? 3 : 2;
	for (let pass = 0; pass < passes; pass++)
		for (let k = 0; k < 3; k++) {
			let before = at[k]!;
			for (let i = 3 + k; i < at.length - 3; i += 3) {
				const own = at[i]!;
				at[i] = (before + 2 * own + at[i + 3]!) / 4;
				before = own;
			}
		}
	for (let i = 1; i < way.length - 1; i++)
		way[i] = { p: [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!], n: way[i]!.n };
}

/** As many steps as wanted, alike in length. */
function even(way: readonly Step[], steps: number, long: boolean): Step[] {
	const at = [0];
	for (let i = 1; i < way.length; i++) {
		const [a, b] = [way[i - 1]!.p, way[i]!.p];
		const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
		at.push(at[i - 1]! + Math.sqrt(x * x + y * y + z * z));
	}
	let i = 1;
	return Array.from({ length: steps + 1 }, (_, k) => {
		// Closer together on the skull, where a tuft bends most.
		const s = at.at(-1)! * (k / steps) ** (long ? 1.3 : 1);
		while (i < way.length - 1 && at[i]! < s) i++;
		const t = Math.min((s - at[i - 1]!) / (at[i]! - at[i - 1]! || 1), 1);
		const [a, b] = [way[i - 1]!, way[i]!];
		const between = (p: V3, q: V3): V3 => [
			mix(p[0], q[0], t),
			mix(p[1], q[1], t),
			mix(p[2], q[2], t)
		];
		return { p: between(a.p, b.p), n: unit(between(a.n, b.n)) };
	});
}

function curled(cut: Cut, steps: Step[], phase: number): Step[] {
	let s = 0;
	return steps.map(({ p, n }, i) => {
		if (!i) return { p, n };
		const q = steps[i - 1]!.p;
		const way: V3 = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
		s += Math.hypot(...way);
		const b = unit(cross(unit(way), n));
		const a = phase + (s / cut.wave!) * Math.PI * 2;
		const much = cut.curl! * (cut.to ? soft(0.02, 0.2, s) : soft(0, cut.wave! * 1.2, s));
		return { p: plus(plus(p, b, Math.sin(a) * much), n, (0.6 + 0.6 * Math.cos(a)) * much), n };
	});
}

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
		const half = (root.wide / 2) * (0.62 + 0.38 * soft(0, 0.3, v)) * (1 - 0.45 * soft(0.5, 1, v));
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
