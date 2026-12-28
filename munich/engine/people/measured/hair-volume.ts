// The volume of a head of hair: one closed skin from the line where hair begins up to the crown.
// Near by it lies under all cards, so that a gap between two of them shows hair and not a hole.
// Further off it is all there is of short hair: there it swells in broad waves that run the way the
// hair is combed. Everything finer is painted on it (look/ground.glsl.ts).
import { MARKS } from '../models/paint';
import { cross, type Shape, type V3 } from '../models/shape';
import { chance } from '../random';
import { combMark, combOf, strandAt } from './hair-comb';
import type { Cut } from './hair-cuts';
import {
	FIELD,
	groundAt,
	groundShare,
	hangs,
	mix,
	napeOf,
	plus,
	soft,
	STRAND,
	told,
	unit
} from './hair-grow';
import { HEART, type Skull } from './hair-scalp';

export type Net = {
	sides: number;
	rows: number;
	/** 0 to 1: how far the closed skin takes over the shape from the cards on it. */
	fills: number;
	/** How much of the height of its waves is left to it; under cards none, they have their own. */
	waves: number;
};

/** Where hair grows on a head: metres inside its line, and how closed the ground may be, 0 to 1. */
export type Area = {
	inside: (way: V3, on: V3) => number;
	closed: (on: V3) => number;
	/** How much light gets there, if something is over it. */
	light?: (way: V3) => number;
	/** Radians from the top of the head back to where all columns meet: over a bare crown. */
	crown?: number;
};

/** The way out to a place round the head and so far up. */
export const toward = (round: number, up: number): V3 => [
	Math.sin(round) * Math.cos(up),
	Math.sin(up),
	-Math.cos(round) * Math.cos(up)
];

/** The same way, tipped back over the crown. */
const tipped = ([x, y, z]: V3, by = 0): V3 => [
	x,
	y * Math.cos(by) - z * Math.sin(by),
	z * Math.cos(by) + y * Math.sin(by)
];

/** A smooth hill or hollow, -1 to 1, for a strand and a place along it; it closes round the head. */
function swell(turn: number, along: number, many: number, salt: number): number {
	const x = (turn - Math.floor(turn)) * many;
	const [i, k] = [Math.floor(x), Math.floor(along)];
	const at = (a: number, b: number) => chance((a % many) + b * 64, salt) * 2 - 1;
	const [u, v] = [soft(0, 1, x - i), soft(0, 1, along - k)];
	return mix(mix(at(i, k), at(i + 1, k), u), mix(at(i, k + 1), at(i + 1, k + 1), u), v);
}
/** How much higher or lower than elsewhere hair stands at a place, as a share of its height. */
function waving(cut: Cut, on: V3): number {
	const [turn, along] = strandAt(combOf(cut), on);
	const wild = Math.min(cut.wild, 0.45);
	return (
		(0.1 + 0.2 * wild) * swell(turn, along * (cut.to ? 9 : 19), 13, 1) +
		(0.04 + 0.2 * wild) * swell(turn, along * (cut.to ? 14 : 31) + 5, 27, 2)
	);
}

/** Down the neck the ways out of the head run along the skin: there hair ends at one height. */
const overNeck = ([, y, z]: V3) => (z > 0 ? (y - 1.566) * 1.4 : 1);

/** The surface of the hair in one direction. */
type Surface = (way: V3) => { p: V3; on: V3; inside: number };
function surfaceOf(cut: Cut, skull: Skull, net: Net, area?: Area): Surface {
	const share = groundShare(cut, net.fills);
	// Few flat faces cut into a round skull: their corners stand out by as much.
	const flat = 2 - Math.cos(Math.PI / net.sides) - Math.cos(Math.PI / 4 / net.rows);
	const cuts = net.fills ? 0.09 * flat : 0;
	return (way) => {
		const on = skull.over(way);
		const { n } = skull.outside(on, false);
		const grows = area?.inside(way, on) ?? (skull.field(way) - 0.475) * FIELD;
		const inside = Math.max(Math.min(grows, overNeck(on)), 0);
		const much = net.waves ? 1 + net.waves * waving(cut, on) : 1;
		const high = groundAt(cut, on, n, inside, share) * much + cuts * soft(0.004, 0.045, inside);
		return { p: plus(on, n, high), on, inside };
	};
}

/** Lifts a point out of the volume of its cut, if it lies in there, and a little further. */
export function lifter(cut: Cut, skull: Skull, net: Net): (p: V3, more: number) => V3 {
	const surface = surfaceOf(cut, skull, net);
	return (p, more) => {
		const from: V3 = [p[0] - HEART[0], p[1] - HEART[1], p[2] - HEART[2]];
		const way = unit(from);
		if (p[1] < 1.6 || skull.field(way) < 0.475) return p;
		const least = surface(way);
		const far = Math.hypot(...least.p.map((v, k) => v - HEART[k]!));
		const wanted = far + more * soft(0, 0.006, least.inside);
		return Math.hypot(...from) < wanted ? plus(HEART, way, wanted) : p;
	};
}

/** Which way the surface faces, from what lies a finger's breadth to its four sides. */
function faces(surface: Surface, way: V3): V3 {
	const a = unit(cross(Math.abs(way[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0], way));
	const b = cross(way, a);
	const at = (v: V3, k: number) => surface(unit(plus(way, v, k))).p;
	const [over, up] = [plus(at(a, 0.1), at(a, -0.1), -1), plus(at(b, 0.1), at(b, -0.1), -1)];
	const n = unit(cross(over, up));
	const out = n[0] * way[0] + n[1] * way[1] + n[2] * way[2] < 0 ? -1 : 1;
	return [n[0] * out, n[1] * out, n[2] * out];
}

/** How far the middle of a face lies below what is `least` metres over the scalp. */
export function sinks(three: readonly { p: V3 }[], skull: Skull, least: number): number {
	const from = [0, 1, 2].map((k) => three.reduce((sum, c) => sum + c.p[k]! / 3, -HEART[k]!));
	const way = unit(from as unknown as V3);
	if (skull.field(way) < 0.53) return 0;
	const skin = Math.hypot(...skull.over(way).map((v, k) => v - HEART[k]!));
	return Math.max(skin + least - Math.hypot(...from), 0);
}

/** Where hair ends on the nape it looks down. What lies a finger's breadth below is the neck, which
 * comes out again there: with that it would look up, and end in a light line. */
const overNape = (n: V3, [, y, z]: V3): V3 =>
	z > 0 ? [n[0], Math.min(n[1], mix(-0.35, 1, soft(1.59, 1.64, y))), n[2]] : n;

/**
 * Flat faces cut into a round skull between their corners. Each corner is lifted by what the faces
 * it belongs to sink in, so that the outline stays the same in every grade.
 */
function lifted(grid: { p: V3; n: V3 }[][], skull: Skull, least: number): void {
	const [sides, rows] = [grid.length, grid[0]!.length - 1];
	for (let pass = 0; pass < 2; pass++) {
		const up = grid.map((column) => column.map(() => 0));
		for (let i = 0; i < sides; i++)
			for (let k = 0; k < rows; k++) {
				const j = (i + 1) % sides;
				for (const three of [
					[i, k, j, k, j, k + 1],
					[i, k, j, k + 1, i, k + 1]
				]) {
					const at = [0, 2, 4].map((o) => [three[o]!, three[o + 1]!] as const);
					const much = sinks(
						at.map(([a, b]) => grid[a]![b]!),
						skull,
						least
					);
					for (const [a, b] of at) up[a]![b] = Math.max(up[a]![b]!, much);
				}
			}
		const top = Math.max(...up.map((column) => column[rows]!));
		for (const [i, column] of grid.entries())
			for (const [k, c] of column.entries()) c.p = plus(c.p, c.n, k === rows ? top : up[i]![k]!);
	}
}

/** From which angle over ear height to which hair grows at a side of the head. */
function reachOf(area: Area | undefined, skull: Skull, round: number): [number, number] {
	const grows = (up: number) => {
		const way = tipped(toward(round, up), area?.crown);
		const on = skull.over(way);
		if (overNeck(on) <= 0) return false;
		return area ? area.inside(way, on) > -0.003 : skull.field(way) > 0.475;
	};
	let low = 1.4;
	// Hair that has gone may be left lower down only: a wreath ends at its rim.
	while (area && low > -1.4 && !grows(low)) low -= 0.02;
	const high = low > 1.38 ? Math.PI / 2 : low;
	// One step further down the neck may be a hand's breadth lower, and hair would hang as a tip there.
	while (low > -1.4 && grows(low - 0.01)) low -= 0.01;
	return [low, high];
}

type Corner = Shape['corners'][number];
const mixed = (a: V3, b: V3, t: number): V3 => [
	mix(a[0], b[0], t),
	mix(a[1], b[1], t),
	mix(a[2], b[2], t)
];

/** Adds the volume of a cut: closed, a little darker under cards, from its line to the crown. */
export function under(s: Shape, cut: Cut, skull: Skull, net: Net, area?: Area): void {
	const { sides, rows, fills } = net;
	const mark = (STRAND.own + STRAND.under + STRAND.id * combMark(cut)) / MARKS;
	const dark = mix(cut.to || cut.tie ? 0.85 : cut.rings ? 0.66 : 0.96, 1, Math.min(fills * 1.5, 1));
	const surface = surfaceOf(cut, skull, net, area);
	// Of long hair the crown is all sheet.
	const crown = ([, y]: V3) => mix(0.3, 0.05, soft(1.66, 1.71, y));
	const corner = (round: number, up: number): Corner => {
		// All meet in one point on top.
		const way = tipped(up < 1.57 ? toward(round, up) : [0, 1, 0], area?.crown);
		const { p: out, on, inside } = surface(way);
		// Under a sheet that hangs over it it keeps clear of the flat faces of that.
		const p = cut.to ? mixed(on, out, mix(1, crown(on), soft(0.002, 0.012, inside))) : out;
		const own = net.waves ? overNape(faces(surface, way), on) : skull.outside(on, false).n;
		// Under cards short hair thins out down the nape; alone it ends where they would.
		const fades = net.waves ? 0.024 : cut.to || cut.tie ? 0.03 : mix(0.03, 0.05, napeOf(on));
		const full = Math.min(inside / fades, area ? area.closed(on) : 1);
		return {
			...{ p, n: unit(plus(own, way, net.waves ? 0.35 : 0.7)), paint: s.paint },
			...{ hold: hangs(p), mark },
			shade:
				mix(0.97, cut.to ? mix(1, dark, crown(on) * 2.5) : dark, soft(0.004, 0.03, inside)) *
				(area?.light?.(way) ?? 1),
			told: told([0, -1, 0], way, 0, full)
		};
	};
	const grid = Array.from({ length: sides }, (_, i) => {
		const round = Math.PI * (1 - (i / sides) * 2);
		const [low, high] = reachOf(area, skull, round);
		return Array.from({ length: rows + 1 }, (_, k) => {
			const t = k / rows;
			// Closer together at the line where hair begins.
			return corner(round, mix(low, high, t < 0.25 ? t * 0.6 : mix(0.15, 1, (t - 0.25) / 0.75)));
		});
	});
	if (!area) lifted(grid, skull, fills ? 0.001 : cut.to ? 0.0004 : 0.0024);
	for (let i = 0; i < sides; i++)
		for (let k = 0; k < rows; k++) {
			const [a, b] = [grid[i]!, grid[(i + 1) % sides]!];
			// At the crown two corners are one, and where nothing grows all three are bare.
			for (const three of [
				[a[k]!, b[k]!, b[k + 1]!],
				[a[k]!, b[k + 1]!, a[k + 1]!]
			])
				if (!same(three) && three.some((c) => c.told![1] > 0)) s.corners.push(...three);
		}
}
const same = ([a, b, c]: Corner[]) =>
	String(a!.p) === String(b!.p) || String(b!.p) === String(c!.p) || String(a!.p) === String(c!.p);
