// The Kleinhesseloher See as a place: where its water, islands, paths, benches, lamps and trees
// are, and how high the ground lies. Whoever builds something at the lake asks here and nowhere
// else, so nothing floats and nobody walks on water. All in the city's frame: metres, x east and
// z south of Marienplatz, y up, zero at Marienplatz' ground.
//
// From the map: SHORE, ISLANDS, PATHS, PIERS, BENCHES, LAMPS, BINS, BUILDINGS, MEADOWS and the
// trees with `known`. Measured from space: the land's height. Chosen: how deep the water is, the
// bank's last metres, the trees in the woods, GARDEN's exact edge and where boats are moored.
import type { Pt } from '../../city/geo';
import { SPECIES, type Species } from '../plants/species';
import { still, type Water } from '../water/surface';
import { Edge, FAR } from './shore/edge';
import { bankAt, depthAt, type Land, landAt, smooth } from './shore/land';
import map from './shore/map.json';
import { ripple } from './shore/ripple';

const points = (flat: readonly number[]): Pt[] => {
	const out: Pt[] = [];
	for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i]!, flat[i + 1]!]);
	return out;
};

/** Height of the calm water (the rivers' bake gives the lake the same), and its deepest place. */
export const LEVEL = -20.5;
export const DEEPEST = 2.1;
/** The ground of the lake's own stage reaches this far; beyond are only trees and sky. */
export const BOX = { minX: 1216, minZ: -2880, maxX: 1920, maxZ: -2032 } as const;

/** The bank as it lies, about 1.2 m from point to point, not closed: the last joins the first. */
export const SHORE: readonly Pt[] = points(map.shore);
/** The 99 mapped points themselves, and the three holes. */
export const MAPPED: readonly (readonly Pt[])[] = map.mapped.map(points);
export type Island = { name: string; outline: readonly Pt[]; middle: Pt };
export const ISLANDS: readonly Island[] = map.isles.map((flat) => {
	const outline = points(flat);
	const sum = outline.reduce((a, p) => [a[0] + p[0], a[1] + p[1]] as Pt, [0, 0] as Pt);
	const middle: Pt = [sum[0] / outline.length, sum[1] / outline.length];
	const names = { Regenteninsel: -2323, Königsinsel: -2501, Kurfürsteninsel: -2553 };
	const gap = (z: number) => Math.abs(z - middle[1]);
	const name = Object.entries(names).sort((a, b) => gap(a[1]) - gap(b[1]))[0]![0];
	return { name, outline, middle };
});

const water = new Edge(map.water);
export { FAR };
/** The lake and the streams that run in and out of it. */
export const isWater = (x: number, z: number): boolean => water.inside(x, z);
/** Metres to the nearest bank: positive on land, negative in the water, never more than FAR. */
export const toBank = (x: number, z: number): number =>
	(water.inside(x, z) ? -1 : 1) * water.near(x, z);
/** For whoever draws the bank: every ring of water with its islands, as x, z, x, z ... */
export const WATER_RINGS: readonly (readonly number[])[] = map.water;

/** The ground, and under water the bed. */
export function groundAt(x: number, z: number): number {
	const off = toBank(x, z);
	if (off <= 0) return LEVEL - depthAt(x, z, -off, DEEPEST);
	// The real land takes over a few metres from the water, or the coarse grid would flood the bank.
	const land = Math.max(landAt(map.land as Land, x, z) - 0.7, 0);
	return LEVEL + bankAt(x, z, off) + land * smooth(3, 40, off) + 0.35 * smooth(2, 14, off);
}

const here = still();
/** waterAt() of engine/water/surface.ts for this lake: the same question, the same answer. */
export function lakeAt(x: number, z: number, time: number, out: Water = here): Water | null {
	const off = toBank(x, z);
	if (off > 0) return null;
	out.depth = depthAt(x, z, -off, DEEPEST);
	out.level = LEVEL + ripple(x, z, time, out.up);
	out.flowX = out.flowZ = 0;
	return out;
}

export type Path = {
	name: string;
	/** footway, path, cycleway, bridleway, steps, residential, service, trunk ... as mapped. */
	kind: string;
	/** paved, unpaved, gravel, dirt, paving_stones. */
	surface: string;
	width: number;
	/** 1 on a bridge, -1 in an underpass, each with the share of the way where it begins and ends. */
	levels: readonly (readonly number[])[];
	line: readonly Pt[];
};
export const PATHS: readonly Path[] = map.paths.map((p) => ({ ...p, line: points(p.line) }));
export const PIERS: readonly (readonly Pt[])[] = map.piers.map(points);
export const BINS: readonly Pt[] = points(map.bins);
export const LAMPS: readonly Pt[] = points(map.lamps);

/** The nearest point of any path, and the way the path runs there. */
export function pathNear(x: number, z: number): { at: Pt; along: Pt; off: number; path: Path } {
	let best = { at: [x, z] as Pt, along: [1, 0] as Pt, off: Infinity, path: PATHS[0]! };
	for (const path of PATHS)
		for (let i = 1; i < path.line.length; i++) {
			const [a, b] = [path.line[i - 1]!, path.line[i]!];
			const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
			const long = Math.hypot(ux, uz) || 1;
			const t = Math.min(Math.max(((x - a[0]) * ux + (z - a[1]) * uz) / (long * long), 0), 1);
			const at: Pt = [a[0] + ux * t, a[1] + uz * t];
			const off = Math.hypot(x - at[0], z - at[1]);
			if (off < best.off) best = { at, along: [ux / long, uz / long], off, path };
		}
	return best;
}

/** A bench and the way whoever sits on it looks: `turn` 0 looks north (-z), a quarter turn east. */
export type Bench = { x: number; z: number; turn: number };
export const BENCHES: readonly Bench[] = points(map.benches).map(([x, z]) => {
	const { at, along } = pathNear(x, z);
	// It stands beside a path and looks across it, or over the water if that lies before it.
	let [lookX, lookZ] = [-along[1], along[0]];
	const wet = (s: number) => {
		for (let d = 4; d < 34; d += 3)
			if (water.inside(x + lookX * s * d, z + lookZ * s * d)) return d;
		return 99;
	};
	const [ahead, behind] = [wet(1), wet(-1)];
	const across = (at[0] - x) * lookX + (at[1] - z) * lookZ;
	if (ahead !== behind ? behind < ahead : across < 0) [lookX, lookZ] = [-lookX, -lookZ];
	return { x, z, turn: Math.atan2(lookX, -lookZ) };
});

export type LakeTree = {
	x: number;
	z: number;
	kind: Species;
	tall: number;
	wide: number;
	/** The map knows this very tree. */
	known: boolean;
};
export const TREES: readonly LakeTree[] = Array.from({ length: map.trees.length / 6 }, (_, i) => {
	const [x, z, kind, tall, wide, known] = map.trees.slice(i * 6, i * 6 + 6) as number[];
	return {
		x: x! / 100,
		z: z! / 100,
		kind: SPECIES[kind!]!,
		tall: tall! / 10,
		wide: wide! / 10,
		known: known === 1
	};
});

export type Building = { name: string; kind: string; height: number | null; ring: readonly Pt[] };
/** Footprints: the Seehaus, the Seestadl, the small houses of the beer garden, the boat house. */
export const BUILDINGS: readonly Building[] = map.buildings.map((b) => ({
	...b,
	ring: points(b.ring)
}));
export const WOODS: readonly (readonly Pt[])[] = map.woods.map(points);
export type Meadow = { name: string; kind: string; rings: readonly (readonly Pt[])[] };
export const MEADOWS: readonly Meadow[] = map.meadows.map((m) => ({
	...m,
	rings: m.rings.map(points)
}));

/** The beer garden between Seehaus and water. The map knows its houses, not its edge: chosen. */
export const GARDEN: readonly Pt[] = [
	[1657.5, -2541],
	[1651.5, -2527],
	[1646.5, -2513],
	[1652, -2506],
	[1672, -2500],
	[1690, -2504],
	[1708, -2516],
	[1709, -2540],
	[1698, -2541],
	[1681, -2536],
	[1681, -2551],
	[1692, -2563],
	[1688, -2577],
	[1668, -2578],
	[1662, -2572],
	[1661, -2556]
];

/** Where feet have left no grass although no way is mapped: around the garden and the Seehaus, and
 * at the boat house. Chosen; seehaus/ground.ts lays its own gravel over the first. */
export const YARDS: readonly (readonly Pt[])[] = [
	points([
		...[1650, -2596, 1668.5, -2597, 1669.2, -2579, 1690, -2578.5, 1690, -2536, 1713, -2542],
		...[1723, -2540, 1722, -2505, 1708, -2503, 1690, -2504.5, 1655, -2502, 1636, -2503],
		...[1636, -2520, 1650, -2545]
	]),
	points([1664, -2653, 1669, -2670, 1682, -2671, 1687, -2656, 1680, -2648, 1668, -2647])
];

/** The boat hire: two mapped piers of wood, 3 m wide, and the boat house behind them. */
export type Mooring = { x: number; z: number; turn: number };
export const HIRE: {
	piers: readonly (readonly Pt[])[];
	width: number;
	/** Height of the planks over the calm water. */
	deck: number;
	house: Pt;
	moorings: readonly Mooring[];
} = { piers: PIERS, width: 3, deck: 0.45, house: [1675, -2660], moorings: moored() };

/** Places for boats on both sides of each pier, bow outwards. `turn` as a bench's: 0 looks north. */
function moored(): Mooring[] {
	const out: Mooring[] = [];
	for (const pier of PIERS) {
		const [a, b] = [pier[0]!, pier.at(-1)!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		for (const side of [1, -1])
			for (let s = 0.9; s < long; s += 1.95) {
				const [x, z] = [a[0] + ux * s - uz * 3.4 * side, a[1] + uz * s + ux * 3.4 * side];
				// Between the piers there is no room to turn, and a boat needs water under all of it.
				if (toBank(x, z) > -1.4 || PIERS.some((p) => p !== pier && reach(p, x, z) < 4.5)) continue;
				out.push({ x, z, turn: Math.atan2(-uz * side, -ux * side) });
			}
	}
	return out;
}

function reach(line: readonly Pt[], x: number, z: number): number {
	let best = Infinity;
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
		const along = ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1);
		const t = Math.min(Math.max(along, 0), 1);
		best = Math.min(best, Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t));
	}
	return best;
}
