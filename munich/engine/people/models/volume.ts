// Hair as a volume: a few skins, one over the other, from the scalp to the tips. The lowest is
// closed, those above it are cut into strands by the shader (look/hair.glsl.ts), so that hair has
// depth and a soft outline instead of the edge of a cap. Every column of a skin follows a strand
// from its end, over the ear and the temple, up to the crown.
import { B } from '../motion/bones';
import { between, clamp } from '../random';
import { trunkOf } from './grow/anatomy';
import { headOf as face } from './grow/face';
import { Field, soft } from './grow/field';
import { COMB_MARK, type Fine, MARKS } from './paint';
import { type Hold, type Ring, type Shape, unit, type V3 } from './shape';
import type { Comb } from './styles';

/** The mark of the lowest ring of hair, caps and hoods; hair frays from there. */
export const HEM = 0.6;
/** Ear height in the middle of the skull: directions over the head are taken from here. */
export const MIDDLE: V3 = [0, 1.668, 0.006];
const SKULL = new Field(face({ sex: 'man' }).slice(0, 3));
const NECK = new Field(trunkOf('man'));

/** A direction over the head: round 0 looks ahead, a quarter turn right; up 0 is ear height. */
export const toward = (round: number, up: number): V3 => [
	Math.sin(round) * Math.cos(up),
	Math.sin(up),
	-Math.cos(round) * Math.cos(up)
];
/**
 * Every hair of every style asks how far the same skull and neck reach, so the answers are kept: a
 * net of one point every four degrees, filled as it is needed, and what lies between is mixed.
 */
const NET = 45;
function kept(ask: (round: number, k: number) => number): (round: number, k: number) => number {
	const known = new Float64Array((NET + 1) * (NET + 1)).fill(Number.NaN);
	const at = (i: number, k: number): number => {
		const o = i * (NET + 1) + k;
		if (Number.isNaN(known[o]!)) known[o] = ask((i / NET) * Math.PI, k / NET);
		return known[o]!;
	};
	// Skull and neck are alike left and right.
	return (round, share) => {
		const turn = Math.abs(Math.atan2(Math.sin(round), Math.cos(round)));
		const [u, v] = [(turn / Math.PI) * NET, clamp(share, 0, 1) * NET];
		const [i, k] = [Math.min(Math.floor(u), NET - 1), Math.min(Math.floor(v), NET - 1)];
		return between(
			between(at(i, k), at(i + 1, k), u - i),
			between(at(i, k + 1), at(i + 1, k + 1), u - i),
			v - k
		);
	};
}
const skull = kept((round, k) => SKULL.reach(MIDDLE, toward(round, (k - 0.5) * Math.PI), 0.16));
export const over = (way: V3, off: number): V3 => {
	const up = Math.asin(clamp(way[1], -1, 1));
	const far = skull(Math.atan2(way[0], -way[2]), up / Math.PI + 0.5) + off;
	return [MIDDLE[0] + way[0] * far, MIDDLE[1] + way[1] * far, MIDDLE[2] + way[2] * far];
};

/** Hair that has left the head goes along with the shoulders it lies on. */
export const hangs = (p: V3): Hold => [B.head, B.chest, clamp((1.56 - p[1]) / 0.14, 0, 0.85)];

/** Long hair leaves the face open between these angles, and falls beside it from the second on. */
const OPEN = [0.98, 1.3] as const;
/** The axis long hair hangs round. */
const AXIS = 0.022;

const flat = (round: number): V3 => [Math.sin(round), 0, -Math.cos(round)];
const broad = kept((round) => SKULL.reach([0, 1.66, AXIS], flat(round), 0.16));
/** The neck and the shoulders down to where the longest hair ends. */
const NAPE = [1.33, 1.59] as const;
const nape = kept((round, k) => NECK.reach([0, between(...NAPE, k), AXIS], flat(round), 0.2));

/** How far from its axis long hair hangs at a height: off the skull, then straight, on the neck. */
function hanging(round: number, y: number): number {
	const back = Math.max(-Math.cos(round), 0);
	const wide = broad(round, 0);
	const low = soft(1.64, 1.5, y);
	// Behind, it falls from the back of the head to the shoulder blades; at the sides straight down.
	const plumb = wide * (1 - (0.1 + 0.22 * back) * low);
	const neck = y < 1.58 ? nape(round, (y - NAPE[0]) / (NAPE[1] - NAPE[0])) + 0.007 : 0;
	// It covers the ears instead of being pierced by them.
	const ear = 0.087 * soft(0.55, 0.85, Math.abs(Math.sin(round))) * soft(1.42, 1.6, y);
	return Math.max(plumb, ear, Math.min(neck, 0.15));
}

type Column = { p: V3; out: V3; up: number }[];

/** One strand's way from its end to the crown, as evenly spaced points on the scalp or in the air. */
function column(c: Comb, round: number, rows: number): Column {
	const a = Math.abs(round);
	// Hair combed aside hangs lower on the side it is combed to.
	const slant =
		c.comb === 'aside' && a < 0.95 ? -Math.sign(c.part || 1) * Math.sin(round * 3.3) : 0;
	const line = c.line(round) - 0.1 * slant;
	const way: Column = [];
	const free = c.to ? soft(OPEN[0], OPEN[1], a) : 0;
	const put = (up: number) => {
		const out = toward(round, up);
		way.push({ p: over(out, 0), out, up });
	};
	if (free > 0) {
		// Ends are cut in a shallow arch, longest behind; at the sides they end on the shoulders.
		const low = Math.max(c.to! + 0.02 * soft(2.6, 1.4, a), 1.478 * soft(2.25, 1.95, a));
		const end = between(1.668, low, free);
		for (let y = end; y < 1.664; y += 0.012) {
			const far = hanging(round, y);
			const out: V3 = [Math.sin(round), 0, -Math.cos(round)];
			way.push({ p: [out[0] * far, y, AXIS + out[2] * far], out, up: -1 });
		}
	}
	const from = free > 0 ? 0 : line;
	for (let k = 0; k <= 24; k++) put(between(from, Math.PI / 2, k / 24));
	return spaced(way, rows);
}

/** The lowest step is short, that is where hair thins out; the others are alike. */
function spaced(way: Column, rows: number): Column {
	const long = [0];
	for (let i = 1; i < way.length; i++)
		long.push(long[i - 1]! + Math.hypot(...way[i]!.p.map((v, j) => v - way[i - 1]!.p[j]!)));
	const all = long.at(-1)!;
	return Array.from({ length: rows + 1 }, (_, r) => {
		const at = r === 0 ? 0 : all * between(Math.min(0.016 / all, 0.12), 1, (r - 1) / (rows - 1));
		let i = 1;
		while (i < way.length - 1 && long[i]! < at) i++;
		const t = clamp((at - long[i - 1]!) / (long[i]! - long[i - 1]! || 1), 0, 1);
		const [a, b] = [way[i - 1]!, way[i]!];
		const mix = (p: V3, q: V3) => p.map((v, j) => between(v, q[j]!, t)) as unknown as V3;
		return { p: mix(a.p, b.p), out: mix(a.out, b.out), up: between(a.up, b.up, t) };
	});
}

/** How thick hair lies at a place: more on top, less in the parting and where it thins out. */
function thick(c: Comb, { p, up }: Column[0], round: number, share: number): number {
	const top = soft(0.25, 1.05, up);
	const [a, part] = [Math.abs(round), c.part * 0.03];
	let t = 0.0015 + c.off * (1 - 0.15 * top) + c.lift * top;
	if (c.comb === 'aside')
		t += c.lift * 0.4 * top * soft(0, 0.05, (p[0] - part) * -Math.sign(c.part || 1));
	if (c.comb === 'back') t += c.lift * 0.35 * soft(0.9, 0.3, a) * soft(0.4, 0.9, up);
	if (c.comb === 'parted' || c.comb === 'aside')
		t *= 1 - 0.5 * soft(0.022, 0, Math.abs(p[0] - part)) * soft(0.06, 0.03, p[2]) * top;
	// No two sides of a head of hair are alike.
	const own = Math.min(Math.cos(Math.max(up, 0)) * 1.6, 1);
	t *=
		1 +
		own * (0.11 * Math.sin(round * 3 + c.part * 5 + up * 4) + 0.07 * Math.sin(round * 7 - up * 9));
	if (c.to && up < 0) return t * (0.55 + 0.45 * soft(0, 0.12, share));
	// A fringe stands off the forehead at once, all other hair grows out of the skin.
	const hem = c.comb === 'ahead' ? -0.1 : -0.035;
	return t * soft(a < 0.9 ? hem : -0.05, a < 0.9 ? 0.16 : 0.3 + 0.35 * (c.fade ?? 0), share);
}

/** Shorn sides: how much of the skin still shows between the hair, up to over the ears. */
function shorn(c: Comb, round: number, share: number, up: number): number {
	const side = soft(0.95, 1.25, Math.abs(round));
	const high = 0.62 * (c.fade ?? 0) * side;
	const own = share === 0 ? 0 : high ? soft(-0.3, high, share) : 1;
	return HEM + (1 - HEM) * Math.min(own, beside(c, round, up));
}
/** Where the hairline climbs steeply next to a strand, hair thins out sideways as well. */
function beside(c: Comb, round: number, up: number): number {
	if (c.to || up < -1) return 1;
	for (let far = 0.04; far < 0.32; far += 0.04)
		if (c.line(round - far) > up || c.line(round + far) > up)
			return Math.min((far * Math.cos(up)) / 0.3, 1);
	return 1;
}

/** Four bits of what the shader has to know of the way hair is combed. */
const KIND = { ahead: 1, parted: 2, aside: 2, back: 3, knot: 4 } as const;
export const markOf = (kind: number, shell: number, part = 0, curl = 0): number =>
	(kind * COMB_MARK.kind +
		shell * COMB_MARK.shell +
		(Math.round(part) + 1) * COMB_MARK.part +
		Math.round(curl * 3) * COMB_MARK.curl) /
	MARKS;

export function volume(s: Shape, c: Comb, fine: Fine, hat = false): void {
	const close = fine === 'closest';
	const long = !!c.to;
	const sides = close ? (hat ? 22 : long ? 28 : 27) : fine ? 13 : 9;
	const rows = close ? (long ? 10 : 8) : fine ? (long ? 7 : 6) : long ? 5 : 4;
	const shells = close ? (long || c.tie ? 3 : 4) : fine ? 2 : 1;
	const columns = Array.from({ length: sides }, (_, i) =>
		column(c, Math.PI * (1 - (i / sides) * 2), rows)
	);
	for (let k = 0; k < shells; k++) {
		// The closed skin lies at half the height, the last one at the tips.
		const high = shells === 1 ? 0.8 : 0.42 + (0.58 * k) / (shells - 1);
		let low = Number.POSITIVE_INFINITY;
		const rings = Array.from({ length: rows + 1 }, (_, r): Ring => {
			const points = columns.map((way, i): V3 => {
				const at = way[r]!;
				const off = thick(c, at, Math.PI * (1 - (i / sides) * 2), r / rows) * high;
				return [at.p[0] + at.out[0] * off, at.p[1] + at.out[1] * off, at.p[2] + at.out[2] * off];
			});
			low = Math.min(low, ...points.map((p) => p[1]));
			const shades = points.map((_, i) => {
				const shade = shorn(c, Math.PI * (1 - (i / sides) * 2), r / rows, columns[i]![r]!.up);
				// Some steps away hair thins out within one row: a corner is in the hem or it is not, and
				// what bulges over the nape as low as the hem is part of it.
				if (fine !== true) return shade;
				return shade < (1 + HEM) / 2 || points[i]![1] < low + 0.008 ? HEM : 1;
			});
			// Beside the face long hair leaps from the temple to the shoulder: it knows where it looks.
			const normals = long && { normals: columns.map((way) => unit(way[r]!.out)) };
			return { points, shades, holds: points.map(hangs), ...normals };
		});
		const level = Math.round((k * 3) / Math.max(shells - 1, 1));
		s.marked(markOf(KIND[c.comb], level, Math.sign(c.part) * (c.part ? 1 : 0), c.curl)).loft(
			rings,
			true,
			true
		);
	}
	s.marked(0);
}

/** What is tied at the back: a tail that hangs from a band, or a knot. */
export function tied(s: Shape, c: Comb, fine: Fine): void {
	const { y, z, knot } = c.tie!;
	const [sides, rows] = fine === 'closest' ? [10, 7] : fine ? [7, 5] : [4, 3];
	const shells = fine === 'closest' ? 3 : fine ? 2 : 1;
	for (let k = 0; k < shells; k++) {
		const high = 1 + 0.22 * k;
		const rings = Array.from({ length: rows + 1 }, (_, r): Ring => {
			const t = r / rows;
			const ring = knot ? bun(knot, t, high) : tail(c.top, t, high);
			const points = Array.from({ length: sides }, (_, i): V3 => {
				const a = (i / sides) * Math.PI * 2;
				const [u, v] = [Math.sin(a), Math.cos(a)];
				// A knot sits on the head, a tail hangs down: their rings lie across the one or the other.
				return knot
					? [u * ring.wide, y + v * ring.wide, z - 0.006 + ring.deep]
					: [
							u * ring.wide,
							y - ring.deep + v * ring.wide * ring.tilt,
							z + ring.out + v * ring.wide * 0.7
						];
			});
			if (!knot) points.reverse();
			const [ends, first] = [!knot && r === rows, knot && r === 0];
			return { points, shade: ends ? HEM : first ? 0.8 : 1, holds: points.map(hangs) };
		});
		const level = shells > 1 ? Math.round((k * 3) / (shells - 1)) : 0;
		s.marked(markOf(knot ? 6 : 5, level, 0, c.curl)).loft(knot ? rings : rings.reverse());
	}
	s.marked(0);
}
const bun = (r: number, t: number, high: number) => {
	const a = (0.12 + 0.88 * t) * Math.PI;
	return {
		wide: Math.max(Math.sin(a), 0) * r * high,
		deep: (0.62 - Math.cos(a) * 0.8) * r * (0.7 + 0.3 * high),
		out: 0,
		tilt: 0
	};
};
const tail = (long: number, t: number, high: number) => ({
	wide: (0.008 + 0.017 * Math.sin(Math.PI * Math.min(t * 0.8 + 0.12, 1)) ** 0.8) * high,
	deep: -0.008 * Math.sin(t * Math.PI) * (1 - t) + long * t ** 1.45,
	out: 0.004 + 0.034 * Math.sin(Math.min(t * 3.2, 1.7)) - 0.012 * t,
	tilt: Math.max(1 - 3.2 * t, 0)
});
