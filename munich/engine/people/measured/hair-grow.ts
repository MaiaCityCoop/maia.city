// Grows one cut: every tuft is a curved strip that starts on the scalp, follows the comb, falls,
// and lies on head, neck and shoulders. The paint in look/strands.glsl.ts cuts it into strands.
import { cross, type V3 } from '../models/shape';
import { chance } from '../random';
import type { Cut } from './hair-cuts';
import { strandWay } from './hair-comb';
import { beside, close, FIELD, groundAt, height, layered } from './hair-height';
import type { Skull } from './hair-scalp';
import { mix, plus, type Root, type Step, soft, unit } from './hair-strip';

export { FIELD, groundAt, groundShare } from './hair-height';
export {
	hangs,
	IDS,
	mix,
	plus,
	type Root,
	type Step,
	STRAND,
	soft,
	strip,
	TIED,
	told,
	unit,
	WIDTHS
} from './hair-strip';

/**
 * Metres from the line where hair begins in which the under layer grows from nothing to closed, and
 * over how many the skin itself turns from bare to hair.
 */
export const EDGE = { from: 0.001, to: 0.016, skin: 0.0165 } as const;

/** a + b * k, one metre long. */
const lean = (a: V3, b: V3, k: number): V3 => {
	const [x, y, z] = [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
	const far = Math.sqrt(x * x + y * y + z * z) || 1;
	return [x / far, y / far, z / far];
};
const within = (low: number, high: number, v: number) => Math.min(Math.max(v, low), high);

type Place = Omit<Root, 'lock'> & {
	/** Of a column of a sheet: the strand of the comb it follows. */
	turn?: number;
};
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
	/** How much of the height the ground under it has; none, if there is no ground. */
	share?: number;
	/** Of a column of a sheet: the strand of the comb it follows (hair-comb.ts). */
	turn?: number;
	/** 0 to 1: where among the others it comes to lie over shoulder and back. */
	own: number;
	/** The height at which it ends, and the scalp field at which cropped hair does. */
	end: number;
	over: number;
};

/** 0 to 1: how much a place belongs to the nape. */
export const napeOf = ([, y, z]: V3) => soft(1.64, 1.6, y) * soft(0.02, 0.05, z);

/** Metres hair is long where it grows: on top, at the sides and at the nape. */
export function longAt(cut: Cut, start: V3, up: number): number {
	return mix(mix(cut.side, cut.nape, napeOf(start)), cut.top, soft(0.42, 0.78, up));
}

/** Strands of a sheet fall behind the shoulders up to so many turns from the back, the others before. */
const SPLIT = 0.36;
/** How far aside each of them comes to lie, 0 to 1: side by side, as they left the head. */
const hangsAt = (turn: number) =>
	turn < SPLIT ? Math.sin((turn / SPLIT) * (Math.PI / 2)) : 1 - 0.8 * soft(SPLIT, 0.46, turn);

function plan(cut: Cut, skull: Skull, root: Place, start: V3, up: number, share?: number): Tuft {
	const r = (salt: number) => chance(root.id + 1, salt) * 2 - 1;
	const top = soft(0.42, 0.78, up);
	const front =
		!!cut.fringe &&
		start[2] < -0.03 - 0.5 * Math.max(Math.abs(start[0]) - 0.04, 0) &&
		start[1] > 1.715;
	const falls = !!cut.to && !front;
	const thin = cut.to ? 1 : 0.45 + 0.55 * soft(0, 0.022, root.inside);
	let long = longAt(cut, start, up) * (0.86 + 0.2 * r(1)) * thin;
	if (cut.to) long = (start[1] - cut.to) * 1.05 + 0.06 * top;
	if (front) long = cut.fringe! + Math.max(start[2] + 0.077, 0) * 1.1 + 0.007 * r(2);
	// At the forehead no two locks are of one length, or short hair ends there in a straight band.
	else if (!cut.to && !cut.tie && start[2] < -0.045 && start[1] > 1.7)
		long *= 0.78 + 0.26 * Math.sin(start[0] * 118 + cut.high * 700) + 0.2 * r(6);
	// Hair cut short is drawn as tufts that lie one after the other, or it would be scales.
	const cropped = !cut.to && !cut.tie && long < 0.034;
	if (cropped) long = mix(0.034, long, 0.3);
	const { turn } = root;
	const phase = turn === undefined ? 3 * r(5) + 25 * root.way[0] : turn * 11;
	// The same way in every grade, or a head would change its shape as one comes nearer.
	const many = falls ? 30 : cut.tie ? 18 : 11;
	return {
		...{ cut, skull, start, front, falls, many, share, cropped: cropped && !top },
		side: Math.sign(turn ?? start[0] - (cut.part ?? 0)) || 1,
		// Nothing stands so far off long hair that one sees the sky below it.
		layer: (cut.to ? 0.2 + 0.7 * root.depth : root.depth) * layered(cut, start),
		step: long / many,
		turned: cut.wild * r(3) * 0.9,
		...{ phase, turn },
		// Each to a place of its own, or they would meet in a rope.
		own: turn === undefined ? 0.5 + 0.5 * Math.sin(phase * 3.1) : hangsAt(Math.abs(turn)),
		end:
			(cut.to ?? 0) + (turn === undefined ? 0.012 * r(4) : 0) + 0.02 * soft(0.03, -0.05, start[2]),
		// Clean at the nape, a little over the line elsewhere.
		over: 0.5 - mix(0.002 + 0.35 * cut.side, 0.003, soft(1.66, 1.63, start[1])) / 0.12
	};
}

/** Where it wants to go: on the skull the comb leads, further on weight does. */
function wanted(t: Tuft, p: V3, n: V3, i: number): V3 {
	const { cut, front, falls, side, start } = t;
	let comb = front ? ([p[0] * 0.8, -0.5, -0.8] as V3) : strandWay(cut, p, n, side, t.turn);
	// Short hair that is combed to a side still falls a little over the forehead.
	if (cut.flow === 'aside') comb = lean(comb, [0, -0.2, -1], 0.35 * soft(-0.03, -0.065, p[2]));
	if (cut.tucked && p[1] < 1.71 && p[2] < 0.05 && Math.abs(p[0]) > 0.045) comb = [0, -0.35, 1];
	comb = lean(comb, cross(n, comb), t.turned * (1 - 0.4 * (i / t.many)));
	if (!falls && !front) return comb;
	// It leaves the forehead and the temples free, and does not cross bare skin.
	if (falls && p[2] < 0 && p[1] > 1.67) {
		const off = soft(0.58, 0.44, t.skull.above(p));
		if (off) comb = unit([comb[0] + 0.5 * off * side, comb[1], comb[2] + 1.6 * off]);
	}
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
		const { own, turn } = t;
		const before = turn === undefined ? start[2] < 0 : Math.abs(turn) > SPLIT && !cut.tucked;
		const behind = turn !== undefined && !before;
		const wide = behind ? 0.092 * own : Math.min(Math.abs(p[0]), 0.056 + 0.04 * own);
		const inward = side * wide - p[0];
		const ahead = -0.048 - 0.03 * own;
		goal[0] += near * within(-1, 1, inward * (behind ? 18 : 10)) - 4 * low * p[0];
		goal[2] += low * (start[2] < 0.012 ? -1.2 : 1);
		// Behind it hangs straight down from the back of the head: drawn in to the neck, its ends would
		// lie on the shoulders like a roof.
		const back = 0.106 - 0.5 * Math.abs(p[0]);
		goal[2] += near * within(before ? -1.3 : 0, 1.3, ((before ? ahead : back) - p[2]) * 11);
	}
	return [mix(comb[0], goal[0], free), mix(comb[1], goal[1], free), mix(comb[2], goal[2], free)];
}

/** Metres off the scalp at which a card lies on the ground, higher the further out it belongs. */
function overGround({ cut, skull, share, layer }: Tuft, p: V3, n: V3, rises: number): number {
	const inside = (skull.above(p) - 0.475) * FIELD;
	if (inside <= 0) return 0;
	// Long hair lies close, or its uppermost cards would stand off as slabs.
	const free = (1 - share!) * (cut.to || cut.tie ? 0.55 : 0.5);
	const own = free * height(cut, p, n) * beside(cut, p, n) * soft(0.004, 0.045, inside);
	return groundAt(cut, p, n, inside, share!) + 0.0008 + own * layer * rises;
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
	// On the shoulders its own weight presses it flat.
	const high = height(cut, p, n) * (falls ? mix(1, 0.15, soft(1.56, 1.47, p[1])) : 1);
	let want = least + high * t.layer * rises * close(cut, t.skull, p) * flat;
	// On the ground, never through it: where a card came out of it one would see a cut edge.
	if (t.share !== undefined) want = Math.max(want, overGround(t, p, n, 0.2 + 0.8 * rises));
	if (d < want) return plus(p, n, want - d);
	// A fringe lies on the head as far as there is hair under it, or it would stand off as a peak.
	if (front) return plus(p, n, (want * 0.55 - d) * mix(0.28, 0.75, soft(1.705, 1.735, p[1])));
	if (p[1] > 1.655 || !cut.to) return plus(p, n, (want - d) * 0.75);
	return plus(p, n, (want - d) * (p[1] < 1.5 ? 0.3 : p[2] > 0.05 ? 0.012 : 0.045));
}

/** One tuft's way from the scalp to its tip, or from the ground that has `share` of the height. */
export function path(cut: Cut, skull: Skull, root: Place, steps: number, share?: number): Step[] {
	const on = skull.over(root.way, 0.0004);
	let { n } = skull.outside(on, false);
	const t = plan(cut, skull, root, on, n[1], share);
	// Single hairs come from below the others.
	const start =
		share === undefined ? on : plus(on, n, overGround(t, on, n, 0) * (root.free ? 0.8 : 1));
	const { front, falls, step } = t;
	const first: V3 = front
		? [start[0] * 0.8, -0.25, -0.9]
		: strandWay(cut, start, n, t.side, t.turn);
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
	if (falls) for (const [i, { p, n }] of out.entries()) out[i] = { p: beneath(p), n };
	if (falls) drapes(out);
	return even(cut.curl ? curled(cut, out, t.phase) : out, steps, falls);
}

/** A curl lies over the others as a small bowed patch; the paint winds its strands to a ring. */
export function ring(cut: Cut, skull: Skull, root: Place, share: number): Step[] {
	const r = (salt: number) => chance(root.id + 1, salt) * 2 - 1;
	const start = skull.over(root.way, 0.0004);
	const { n } = skull.outside(start, false);
	const inside = (skull.above(start) - 0.475) * FIELD;
	const own = (1 - share) * height(cut, start, n) * soft(0.004, 0.045, inside);
	const size = root.wide / 2;
	// Two ways along the scalp, both tilted out of it, less where it lies close.
	// Few broad ones from afar lie flat, or their ends would be tufts that stand off the head.
	const near = soft(0.9, 0.87, share);
	const ground = 0.0015 + groundAt(cut, start, n, inside, share);
	const free = Math.min((ground + own) / 0.014, 1) * mix(0.15, 1, near);
	const [leans, tips] = [0.42 * free * r(4), 0.4 * free * r(5)];
	// Its lower end stays in the closed hair, or one would see the sky between both.
	const far =
		ground + Math.min(own * root.depth, 0.7 * size * Math.max(Math.abs(leans), Math.abs(tips)));
	const a = unit(plus(cross(n, unit([r(2), 0.3, r(3)])), n, leans));
	const tilted = unit(plus(n, cross(n, a), tips));
	const out = unit(plus(tilted, a, -(tilted[0] * a[0] + tilted[1] * a[1] + tilted[2] * a[2])));
	const b = cross(a, out);
	return [-1, 0, 1].map((k) => {
		const flat = plus(plus(start, n, far + (k ? 0 : size * 0.35 * near)), a, k * size);
		// And they bend with it, their ends in the closed hair.
		const lies = far - (k ? 0.003 : 0) - skull.outside(flat, false).d;
		const p = plus(flat, n, lies * (1 - near));
		// Both its edges have to clear the skin, not only its middle.
		const d = Math.min(...[-size, 0, size].map((e) => skull.outside(plus(p, b, e), false).d));
		return { p: d < 0.002 ? plus(p, n, 0.002 - d) : p, n: unit(plus(out, a, 0.4 * k)) };
	});
}

/**
 * Below the ears hair hangs down again and does not go on outwards, where few steps would make a
 * spike of it; and beside the throat it stays at the side.
 */
function beneath([x, y, z]: V3): V3 {
	const least = 0.084 * soft(-0.025, -0.05, z) * soft(1.6, 1.53, y);
	const own = Math.max(Math.abs(x), least);
	const much = soft(1.69, 1.66, y) * soft(1.53, 1.56, y);
	return [Math.sign(x) * (own - Math.max(own - 0.1, 0) * 0.7 * much), y, z];
}

/**
 * Its own weight pulls hair straight between the places it lies on: from the back of the head to the
 * shoulder blades it is one line. Drawn in to the neck between them, its ends would kick out.
 */
function drapes(way: Step[]): void {
	const from = way.findIndex(({ p }) => p[1] < 1.69);
	if (from < 0 || way.at(-1)!.p[2] < 0.04) return;
	for (let i = from; i < way.length - 1; ) {
		// The next place it lies on is the one that stands out furthest, seen from here.
		const [, y, z] = way[i]!.p;
		let [next, most] = [i + 1, -Infinity];
		for (let k = i + 1; k < way.length; k++) {
			const [, low, out] = way[k]!.p;
			const slope = (out - z) / Math.max(y - low, 1e-5);
			if (slope > most) [next, most] = [k, slope];
		}
		for (let k = i + 1; k < next; k++) {
			const { p, n } = way[k]!;
			way[k] = { p: [p[0], p[1], Math.max(p[2], z + most * (y - p[1]))], n };
		}
		i = next;
	}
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
