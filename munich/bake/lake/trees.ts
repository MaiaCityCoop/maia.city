// Which trees stand at the lake. The map knows 150 single trees by their place and the woods by
// their outline; the woods are filled here, denser and wilder on the islands. Kinds and sizes are
// chosen, not mapped: what the park's old stock is made of, by a steady number of the place.
import { type Box, inBox, type Pt } from '../../city/geo';
import { chance, SPECIES, type Species } from '../../engine/plants/species';

type Way = { line: number[]; width: number };
type Shut = { ring: number[]; pad: number };
export type Ground = {
	near: Box;
	single: { at: Pt; evergreen: boolean }[];
	woods: Pt[][][];
	scrub: Pt[][][];
	isles: Pt[][];
	shore: Pt[];
	paths: Way[];
	shut: Shut[];
};

const inside = (rings: readonly Pt[][], x: number, z: number): boolean => {
	let odd = false;
	for (const ring of rings)
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const [a, b] = [ring[i]!, ring[j]!];
			if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0])
				odd = !odd;
		}
	return odd;
};
const pairs = (flat: readonly number[]): Pt[] => {
	const out: Pt[] = [];
	for (let i = 0; i < flat.length; i += 2) out.push([flat[i]!, flat[i + 1]!]);
	return out;
};
function toLine(line: readonly Pt[], x: number, z: number, closed: boolean): number {
	let best = Infinity;
	for (let i = closed ? 0 : 1; i < line.length; i++) {
		const [a, b] = [line[(i + line.length - 1) % line.length]!, line[i]!];
		const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
		const t = Math.min(
			Math.max(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1), 0),
			1
		);
		best = Math.min(best, Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t));
	}
	return best;
}

/** Tall trees of the park's woods, and how often. */
const WOOD: [Species, number][] = [
	['maple', 0.3],
	['lime', 0.24],
	['hornbeam', 0.16],
	['chestnut', 0.08],
	['robinia', 0.06],
	['birch', 0.05],
	['poplar', 0.03],
	['plane', 0.02],
	['spruce', 0.06]
];
/** Trees that stand alone on a meadow or at the water. */
const LONE: [Species, number][] = [
	['lime', 0.32],
	['maple', 0.26],
	['chestnut', 0.2],
	['plane', 0.12],
	['hornbeam', 0.06],
	['birch', 0.04]
];
function pick(from: [Species, number][], luck: number): Species {
	let left = luck * from.reduce((sum, [, w]) => sum + w, 0);
	for (const [kind, w] of from) if ((left -= w) <= 0) return kind;
	return from[0]![0];
}
const SIZE: Partial<Record<Species, [number, number, number]>> = {
	lime: [19, 27, 0.6],
	maple: [17, 25, 0.72],
	plane: [21, 28, 0.78],
	chestnut: [16, 23, 0.74],
	robinia: [15, 21, 0.6],
	hornbeam: [13, 19, 0.68],
	poplar: [24, 31, 0.34],
	birch: [15, 21, 0.44],
	spruce: [18, 27, 0.3],
	bush: [1.6, 4.2, 1.25]
};

/** Flat list of x, z (cm), kind, tall, wide (dm), and 1 for a tree the map knows. */
export function plant(g: Ground): number[] {
	const out: number[] = [];
	const ways = g.paths.map((p) => ({ line: pairs(p.line), half: p.width / 2 }));
	const shut = g.shut.map((s) => ({ ring: pairs(s.ring), pad: s.pad }));
	const free = (x: number, z: number, room: number) =>
		!ways.some((w) => toLine(w.line, x, z, false) < w.half + room) &&
		!shut.some((s) => {
			const isle = g.isles.some((ring) => inside([ring], x, z));
			return (!isle && inside([s.ring], x, z)) || toLine(s.ring, x, z, true) < s.pad;
		});
	const put = (x: number, z: number, kind: Species, known: boolean, scale = 1) => {
		const [least, most, wide] = SIZE[kind] ?? [14, 20, 0.6];
		const tall = (least + (most - least) * chance(x, z + 3)) * scale;
		const broad = tall * wide * (0.86 + 0.28 * chance(z, x + 5));
		const sizes = [Math.round(tall * 10), Math.round(broad * 10), known ? 1 : 0];
		out.push(Math.round(x * 100), Math.round(z * 100), SPECIES.indexOf(kind), ...sizes);
	};
	const taken: Pt[] = [];
	for (const { at, evergreen } of g.single) {
		put(at[0], at[1], evergreen ? 'spruce' : pick(LONE, chance(at[0], at[1])), true);
		taken.push(at);
	}
	const fill = (rings: Pt[][], gap: number, kinds: [Species, number][], room: number, s = 1) => {
		const all = rings.flat();
		const [xs, zs] = [all.map((p) => p[0]), all.map((p) => p[1])];
		const from = (v: number[]) => Math.floor(Math.min(...v) / gap);
		const to = (v: number[]) => Math.ceil(Math.max(...v) / gap);
		for (let j = from(zs); j <= to(zs); j++)
			for (let i = from(xs); i <= to(xs); i++) {
				const x = (i + 0.1 + 0.8 * chance(i * 3.1, j * 1.7)) * gap;
				const z = (j + 0.1 + 0.8 * chance(j * 2.3, i * 4.9)) * gap;
				if (chance(x, z * 1.3) < 0.1 || !inside(rings, x, z) || !free(x, z, room)) continue;
				if (taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < gap * 0.7)) continue;
				put(x, z, pick(kinds, chance(x * 1.1, z)), false, s);
			}
	};
	for (const rings of g.woods) {
		const isle = g.isles.some((ring) => inside([ring], rings[0]![0]![0], rings[0]![0]![1]));
		if (isle) continue;
		// Far woods are only a line of crowns: fewer trees, and nobody sees what grows under them.
		if (!rings[0]!.some(([x, z]) => inBox(x, z, g.near))) fill(rings, 10.5, WOOD, 1.6);
		else {
			fill(rings, 8.6, WOOD, 1.6);
			fill(rings, 8.1, [['bush', 1]], 0.9, 0.9);
		}
	}
	for (const rings of g.scrub) fill(rings, 2.6, [['bush', 1]], 0.4);
	for (const isle of g.isles) {
		fill([isle], 6.2, WOOD, 1.2, 0.86);
		fill([isle], 3.6, [['bush', 1]], 0.6, 1.1);
	}
	return out;
}
