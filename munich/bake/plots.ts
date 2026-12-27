// The ground between the houses round the stadium in Giesing, where the map says nothing: cut into
// plots as a surveyor would, along the streets, and each one a garden, a gravel yard or a paved
// one, with a hedge at many a border. Without it the whole quarter stands on one grey slab.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Pt } from '../city/geo';
import { heightField, type HeightAt, type HeightMeta } from '../city/height';
import { within } from '../city/outlines';
import { unpack } from '../city/pack';
import type { Kind } from '../engine/ground/kinds';
import { HALF, LINE } from '../engine/giesing/plan';
import { along, bar, grow, lengthOf, pad } from '../engine/ground/plan/shapes';
import { CENTRE, TURN } from '../engine/stadium/plan/frame';
import {
	area,
	boundsOf,
	combine,
	overlaps,
	type Paths,
	solids,
	toPath,
	toRing,
	widen
} from './clip';
import { hash, linesOfRow, polygonsOf, type Row, rows } from './source';
import type { Way } from './streets';

/** Metres from the stadium up to which the ground is told, all round it. */
const REACH = 460;
/** Pavement left along a street, and along a path. */
const [BESIDE, NARROW] = [2.7, 0.2];
/** No plot is longer than this, nor larger. */
const [LONGEST, LARGEST] = [46, 900];
/** From one metre up in ten on, nobody lays slabs. */
export const STEEP = 0.1;

export type Lot = { kind: Kind; paths: Paths };
export type Hedge = { ring: Pt[]; tall: number };
type House = { paths: Paths; box: ReturnType<typeof boundsOf>; low: boolean };
/** A plot before anybody has decided what lies on it, and the lines it was cut along. */
type Cut = { paths: Paths; seed: string };

const near = (p: Pt, by = 0) => Math.hypot(p[0] - CENTRE[0], p[1] - CENTRE[1]) < REACH + by;
const isArea = (r: Row) => r.geometry.type.includes('Polygon');
const all = (list: Row[]): Paths =>
	list
		.filter(isArea)
		.flatMap((r) => polygonsOf(r.geometry))
		.filter((rings) => rings[0]!.some((p) => near(p, 200)))
		.flatMap((rings) => combine('union', rings.map(toPath)));

/** The square the plots are cut from, laid as the stadium lies. */
const field = (): Paths => [bar([...CENTRE] as Pt, [Math.cos(TURN), Math.sin(TURN)], 700, 700)];

function houses(): House[] {
	return rows('building')
		.filter((r) => isArea(r) && !r.is_underground)
		.flatMap((r) =>
			polygonsOf(r.geometry)
				.filter((rings) => near(rings[0]![0]!, 60))
				.map((rings) => {
					const paths = combine('union', rings.map(toPath));
					const tall = Number(r.height) || Number(r.num_floors) * 3.2 || 0;
					const shed = /^(garage|garages|shed|industrial|warehouse|commercial|retail)$/;
					const low = shed.test(String(r.class)) || (tall ? tall < 5 : size(paths) < 90);
					return { paths, box: boundsOf(paths), low };
				})
		);
}

const size = (paths: Paths) => paths.reduce((sum, p) => sum + area(p), 0);
const DRIVEN = /^(road|lane|trambed)$/;

/** What the map tells: streets with their pavements, greens, squares, water and the ground itself. */
function told(ways: readonly Way[]): Paths {
	const streets = ways
		.filter((w) => w.line.some((p) => near(p, 60)))
		.flatMap((w) => {
			const rim = DRIVEN.test(w.paved) && w.kind !== 'service' ? BESIDE : NARROW;
			return widen(w.line, w.spread + rim * 2, 0.15);
		});
	const known =
		/^(grass|park|garden|meadow|pitch|playground|track|pedestrian|plaza|stadium|cemetery|construction|recreation_ground|village_green|flowerbed|traffic_island)$/;
	const land = [...rows('land_use'), ...rows('land'), ...rows('water')].filter(
		(r) =>
			known.test(String(r.class)) || /^(forest|shrub|river|stream|canal)$/.test(String(r.subtype))
	);
	const stops = rows('infrastructure').filter((r) => r.class === 'platform');
	return combine('union', [...streets, ...all(land), ...all(stops)]);
}

/** The way a plot lies: the turn at which the box around it is smallest. */
function lying(paths: Paths): { at: Pt; dir: Pt; long: number; wide: number } {
	const points = toRing(paths[0]!);
	let best = { at: points[0]!, dir: [1, 0] as Pt, long: Infinity, wide: Infinity };
	for (let turn = 0; turn < 90; turn += 3) {
		const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
		const u = points.map(([x, z]) => x * c + z * s);
		const v = points.map(([x, z]) => z * c - x * s);
		const [u0, u1] = [Math.min(...u), Math.max(...u)];
		const [v0, v1] = [Math.min(...v), Math.max(...v)];
		if ((u1 - u0) * (v1 - v0) >= best.long * best.wide) continue;
		const [m, n] = [(u0 + u1) / 2, (v0 + v1) / 2];
		const flat = u1 - u0 >= v1 - v0;
		best = {
			at: [m * c - n * s, m * s + n * c],
			dir: flat ? [c, s] : [-s, c],
			long: Math.max(u1 - u0, v1 - v0),
			wide: Math.min(u1 - u0, v1 - v0)
		};
	}
	return best;
}

/** Halves a block across its longer side until its plots have the size of plots. */
function* plotsOf(paths: Paths, seed: string): Generator<Cut> {
	const { at, dir, long, wide } = lying(paths);
	if (long < 16 || (long < LONGEST && size(paths) < LARGEST * (0.6 + hash(seed, 3) * 0.6))) {
		yield { paths, seed };
		return;
	}
	const off = (hash(seed) - 0.5) * 0.24 * long;
	for (const side of [-1, 1]) {
		const far = off * side + long;
		const half = bar(
			[at[0] + dir[0] * side * far, at[1] + dir[1] * side * far],
			dir,
			long * 2,
			wide * 3
		);
		// Seen from the other half the cut lies on the other side of the middle.
		let n = 0;
		for (const part of solids(combine('and', paths, [half])))
			if (size(part) > 12) yield* plotsOf(part, `${seed}${side > 0 ? 'b' : 'a'}${n++}`);
	}
}

/** The hedges the map has there. They need earth, so nobody has paved the plot they stand on. */
const hedgerows = (): Paths =>
	rows('infrastructure')
		.filter((r) => r.class === 'hedge')
		.flatMap((r) => [
			...all([r]),
			...linesOfRow(r.geometry)
				.filter((line) => near(line[0]!))
				.flatMap((line) => widen(line, 1))
		]);

/** What the people there made of it: gardens at the houses, yards where the sheds stand. */
function kindOfPlot(cut: Cut, around: readonly House[], hedges: Paths, steep: boolean): Kind {
	const { paths, seed } = cut;
	const paved = size(combine('and', hedges, paths)) > 0.5 ? 'gravel' : 'yard';
	const luck = hash(seed, 7);
	if (steep) return 'grass';
	const box = boundsOf(paths);
	const here = around.filter((h) => overlaps(h.box, box));
	const built = (low: boolean) =>
		here
			.filter((h) => h.low === low)
			.reduce((sum, h) => sum + size(combine('and', h.paths, paths)), 0);
	const [sheds, homes] = [built(true), built(false)];
	if (sheds + homes > size(paths) * 0.8) return paved;
	if (sheds > homes) return luck < 0.55 ? paved : luck < 0.8 ? 'gravel' : 'grass';
	return luck < 0.64 ? 'grass' : luck < 0.82 ? 'gravel' : paved;
}

function slopeAt(height: HeightAt, x: number, z: number): number {
	const d = 4;
	return (
		Math.hypot(height(x + d, z) - height(x - d, z), height(x, z + d) - height(x, z - d)) / d / 2
	);
}

function steepIn(height: HeightAt, paths: Paths): boolean {
	const b = boundsOf(paths);
	return slopeAt(height, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2) > STEEP;
}

/** Pavements on a slope: asphalt, which bends with it. */
function slopes(height: HeightAt, ways: readonly Way[]): Paths {
	const out: Paths = [];
	for (const w of ways)
		for (let i = 1; i < w.line.length; i++) {
			const [a, b] = [w.line[i - 1]!, w.line[i]!];
			const middle: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
			if (!near(middle)) continue;
			if (slopeAt(height, ...middle) < STEEP) continue;
			out.push(...widen([a, b], w.spread + BESIDE * 2 + 1, 0.2));
		}
	return combine('minus', combine('union', out), viaduct());
}

/** Under the ring road nothing is laid out: what lies there is the city's own. */
const viaduct = (): Paths =>
	widen(
		LINE.map(({ x, z }): Pt => [x, z]),
		(HALF + 2) * 2,
		0.2
	);

/** The land as it was baked before: the slopes are read from it. */
function baked(): HeightAt {
	const file = new URL('../assets/terrain.bin', import.meta.url);
	if (!existsSync(file)) return () => 0;
	const { arrays, meta } = unpack(new Uint8Array(gunzipSync(readFileSync(file))).buffer);
	return heightField(meta as HeightMeta, arrays.cm as Int16Array);
}

/** `trees` and `bushes` are where somebody planted one in a garden. */
type Ground = { lots: Lot[]; slopes: Paths; hedges: Hedge[]; trees: Pt[]; bushes: Pt[] };
let made: Ground | undefined;

/** All plots with what lies on them, and the hedges between them. The same for every bake. */
export function plotsRound(ways: readonly Way[]): Ground {
	if (made) return made;
	const height = baked();
	const around = houses();
	const lots: Lot[] = [];
	const hedges: Hedge[] = [];
	const [trees, bushes]: Pt[][] = [[], []];
	const free = combine('minus', field(), [...told(ways), ...viaduct()]);
	const ponds = grow(all(rows('water')), 0.4);
	const grown = hedgerows();
	solids(free).forEach((block, i) => {
		if (size(block) < 40) return;
		for (const cut of plotsOf(block, `block ${i} `)) {
			const verge = lying(cut.paths).wide < 6;
			const steep = verge || steepIn(height, cut.paths);
			const kind = kindOfPlot(cut, around, grown, steep);
			lots.push({ kind, paths: cut.paths });
			if (kind !== 'grass' || verge) continue;
			const walls = wallsAt(cut, around);
			if (!steep) hedges.push(...hedgesOf(cut, [...grow(walls, 0.7, 0.1), ...ponds]));
			trees!.push(...planted(cut, walls, 9, 0.42));
			bushes!.push(...planted(cut, walls, 4.5, 0.2));
		}
	});
	made = { lots, slopes: slopes(height, ways), hedges, trees: trees!, bushes: bushes! };
	return made;
}

/** The houses on a plot and close to it, as one area. */
function wallsAt({ paths }: Cut, around: readonly House[]): Paths {
	const box = pad(boundsOf(paths), 4);
	return combine(
		'union',
		around.filter((h) => overlaps(h.box, box)).flatMap((h) => h.paths)
	);
}

/** A garden's hedge: all along its border but where a house or a pond is, with gates left open. */
function hedgesOf({ paths, seed }: Cut, taken: Paths): Hedge[] {
	if (hash(seed, 11) > 0.72 || size(paths) < 90) return [];
	const wide = 0.55 + hash(seed, 12) * 0.3;
	const line = combine('minus', grow(paths, -0.12, 0.1), grow(paths, -0.12 - wide, 0.1));
	const gates: Paths = [];
	const ring = toRing(paths[0]!);
	const closed = [...ring, ring[0]!];
	const long = lengthOf(closed);
	for (const { at, dir } of along(closed, long / 3, (long / 3) * hash(seed, 13)))
		gates.push(bar(at, dir, 2.6 + hash(seed, 14) * 2, 4));
	const tall = 0.95 + hash(seed, 15) * 0.9;
	return solids(combine('minus', line, [...gates, ...taken]))
		.filter((part) => size(part) > 1.5)
		.map((part) => ({ ring: toRing(part[0]!), tall }));
}

/** Where something grows in a garden: anywhere but at its border and close to a house. */
function planted({ paths, seed }: Cut, walls: Paths, step: number, share: number): Pt[] {
	const inner = combine('minus', grow(paths, -1.8, 0.2), grow(walls, step / 4 + 0.7, 0.2));
	const out: Pt[] = [];
	for (const [k, part] of solids(inner).entries()) {
		const box = boundsOf(part);
		const rings = part.map(toRing);
		let n = 0;
		for (let x = box.minX; x < box.maxX; x += step)
			for (let z = box.minZ; z < box.maxZ; z += step) {
				const name = `${seed}${k} ${step} ${n++}`;
				const p: Pt = [x + hash(name, 1) * step, z + hash(name, 2) * step];
				if (hash(name) > share || !within(rings[0]!, ...p)) continue;
				if (!rings.slice(1).some((hole) => within(hole, ...p))) out.push(p);
			}
	}
	return out;
}
