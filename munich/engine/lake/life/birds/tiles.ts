// Lays the feathers: from a coat's patches to a list of single feathers in the order they are
// painted, from the tail to the bill, so that each lies over the root of the one behind it.
import { between, chance } from '../../../people/random';
import type { Patch } from './coats';

/** Numbers of a feather for the painter: four texels' worth. */
export const PER_FEATHER = 16;
export type Metric = {
	/** Metres along the picture, and across it at a share of its length. */
	long: number;
	girth: (u: number) => number;
};

/** sRGB to the square root of light, which is what the painter works in. */
const channel = (hex: number, shift: number) => (((hex >> shift) & 255) / 255) ** 1.1;
const RAD = Math.PI / 180;

export function layFeathers(patches: readonly Patch[], metric: Metric, seed: number): number[] {
	const out: number[] = [];
	patches.forEach((patch, n) =>
		(patch.behind ? layRows : layTiles)(out, patch, metric, seed * 64 + n)
	);
	return out;
}

/** Rows from tail to head, tiles in a row half a feather out of step with the next row. */
function layTiles(out: number[], patch: Patch, { long, girth }: Metric, seed: number): void {
	const [from, to] = patch.u;
	const rows = Math.max(Math.ceil(((to - from) * long) / patch.free), 1);
	for (let i = 0; i <= rows; i++) {
		const u = from + ((to - from) * i) / rows;
		const t = i / rows;
		const v0 = between(patch.v[0][0], patch.v[1][0], t);
		const v1 = between(patch.v[0][1], patch.v[1][1], t);
		// Measured at the feather's middle: a tail is so thin that one feather measured at its tip
		// would lie right round it and hide everything.
		const round = girth(Math.min(u + (patch.long * 0.5) / long, 1));
		const step = (patch.wide * 0.62) / round;
		const count = Math.ceil((v1 - v0) / step);
		for (let k = 0; k <= count; k++) {
			const id = seed * 7919 + i * 211 + k;
			const v = v0 + (k + (i % 2) * 0.5) * step;
			if (v > v1 + step * 0.5) continue;
			feather(out, patch, u, v, t, round, long, id);
		}
	}
}

/** Rows from the trailing edge forward; a feather's own slant points it backwards. */
function layRows(out: number[], patch: Patch, { long, girth }: Metric, seed: number): void {
	const [from, to] = patch.u;
	const [top, end] = [patch.v[0][0], patch.v[0][1]];
	const wide = girth(0.5);
	const rows = Math.max(Math.round(((end - top) * wide) / patch.free), 0);
	const count = Math.max(Math.round(((to - from) * long) / (patch.wide * 0.62)), 1);
	for (let i = 0; i <= rows; i++) {
		const v = end - ((end - top) * i) / Math.max(rows, 1);
		for (let k = 0; k <= count; k++) {
			const u = from + ((to - from) * (k + (i % 2) * 0.5)) / count;
			feather(out, patch, u, v, k / count, wide, long, seed * 7919 + i * 211 + k);
		}
	}
}

function feather(
	out: number[],
	patch: Patch,
	u: number,
	v: number,
	t: number,
	round: number,
	long: number,
	id: number
): void {
	const loose = patch.loose ?? 0.25;
	const r = (n: number) => chance(id, n) * 2 - 1;
	const size = 1 + r(1) * 0.12;
	const light = 1 + r(2) * (patch.vary ?? 0.1);
	const mixed = (a: number, b: number, shift: number) =>
		between(channel(a, shift), channel(b, shift), t) * light;
	const { colour, into = colour, seam = colour, core = colour } = patch;
	out.push(
		u + (r(3) * loose * patch.free) / long,
		v + (r(4) * loose * patch.wide * 0.3) / round,
		(patch.slant ?? 0) * RAD + r(5) * loose * 0.35,
		chance(id, 6) * 97,
		(patch.long * size) / long,
		(patch.wide * size) / round,
		long,
		round,
		mixed(colour, into, 16),
		mixed(colour, into, 8),
		mixed(colour, into, 0),
		(patch.pattern ?? 0) + (patch.square ? 8 : 0) + (patch.lift ?? 0.6) * 0.9,
		// Seam and core as whole numbers; the painter takes them apart again.
		seam,
		patch.seam === undefined ? 0 : (patch.rim ?? 0.12),
		core,
		patch.deep ?? 0
	);
}
