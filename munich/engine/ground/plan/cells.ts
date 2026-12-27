// Cuts the ground cell by cell into its kinds. Every square metre goes to exactly one kind, so
// nothing flickers and nothing overlaps; only the heights differ, and small walls close the steps.
import { CORE, WORLD, type Box, type Pt } from '../../../city/geo';
import { boxPath, combine, overlaps, triangulate, type Paths, type Tri } from '../../../bake/clip';
import { GUTTER, KERB, KERB_STONE, type Kind, kindOf, KINDS, LOWER, UPPER } from '../kinds';
import { borders, dip, type Edge, folds, type Ramp, ribs, split, sunken } from './carriage';
import type { Shapes } from './paving';
import { clean, close, grow, pad } from './shapes';

/** The terrain's own grid: within one square of it the ground is as good as flat. */
export const CORE_CELL = 32;
const FAR_CELL = 128;
/** `coarse` cells draw the centre a second time, without kerbs and paint, for the view from afar. */
export type Cell = { box: Box; core: boolean; coarse?: boolean };
/** Heights are metres above the pavement, one per corner. */
export type Piece = { kind: Kind; tri: Tri; lift: number[] };
export type Wall = { a: Pt; b: Pt; low: number; highA: number; highB: number; kind: Kind };
export type Cut = { pieces: Piece[]; walls: Wall[] };

const inside = (a: Box, b: Box) =>
	a.minX >= b.minX && a.maxX <= b.maxX && a.minZ >= b.minZ && a.maxZ <= b.maxZ;

export function cells(): Cell[] {
	const out: Cell[] = [];
	const put = (x: number, z: number, size: number, core: boolean) =>
		out.push({ box: { minX: x, minZ: z, maxX: x + size, maxZ: z + size }, core });
	for (let x = CORE.minX; x < CORE.maxX; x += CORE_CELL)
		for (let z = CORE.minZ; z < CORE.maxZ; z += CORE_CELL) put(x, z, CORE_CELL, true);
	for (let x = WORLD.minX; x < WORLD.maxX; x += FAR_CELL)
		for (let z = WORLD.minZ; z < WORLD.maxZ; z += FAR_CELL) {
			const box = { minX: x, minZ: z, maxX: x + FAR_CELL, maxZ: z + FAR_CELL };
			if (inside(box, CORE)) continue;
			if (!overlaps(pad(box, 1), CORE)) {
				put(x, z, FAR_CELL, false);
				continue;
			}
			// A cell across the edge of the centre: only the small cells outside it.
			for (let i = 0; i < FAR_CELL; i += CORE_CELL)
				for (let j = 0; j < FAR_CELL; j += CORE_CELL) {
					const at = { minX: x + i, minZ: z + j, maxX: x + i + 32, maxZ: z + j + 32 };
					if (!overlaps(at, CORE)) put(x + i, z + j, CORE_CELL, false);
				}
		}
	return out;
}

export function coarseCells(): Cell[] {
	const out: Cell[] = [];
	for (let x = CORE.minX; x < CORE.maxX; x += 2 * CORE_CELL)
		for (let z = CORE.minZ; z < CORE.maxZ; z += 2 * CORE_CELL) {
			const box = { minX: x, minZ: z, maxX: x + 2 * CORE_CELL, maxZ: z + 2 * CORE_CELL };
			out.push({ box, core: false, coarse: true });
		}
	return out;
}

/** 1 in the centre, falling to 0 at its edge: beyond it streets lie level with everything. */
export function depth(x: number, z: number): number {
	const edge = Math.min(x - CORE.minX, CORE.maxX - x, z - CORE.minZ, CORE.maxZ - z);
	return Math.min(Math.max(edge / CORE_CELL, 0), 1);
}

type Taken = { rest: Paths; own: [Kind, Paths][] };

/** Gives each kind its share of an area, in the order of its list; the last takes the rest. */
function share(area: Paths, order: readonly { name: Kind }[], of: (k: Kind) => Paths): Taken {
	let rest = area;
	const own: [Kind, Paths][] = [];
	for (const { name } of order.slice(0, -1)) {
		if (!rest.length) break;
		const shape = of(name);
		if (!shape.length) continue;
		const mine = combine('and', shape, rest);
		if (!mine.length) continue;
		own.push([name, mine]);
		rest = combine('minus', rest, shape);
	}
	if (rest.length) own.push([order.at(-1)!.name, rest]);
	return { rest, own };
}

/** The sunken area of a cell; islands for people waiting stay up. */
export function lowArea(box: Box, shapes: Shapes): Paths {
	const wide = sunken(shapes.low, box);
	const islands = shapes.platforms.at(pad(box, 1));
	return wide.length && islands.length ? combine('minus', wide, islands) : wide;
}

const levelOf = (kind: Kind) => KINDS[kindOf(kind)]!.level;
const WET: Kind[] = ['foam', 'basin', 'pool', 'river', 'pond'];
/** Kinds with a height of their own, which no ramp bends. */
const SET: Kind[] = [...WET, 'rim'];

export function cutCell({ box, core }: Cell, shapes: Shapes, ramps: readonly Ramp[]): Cut {
	const frame = [boxPath(box)];
	if (!core) return plain(box, frame, shapes);
	const wide = lowArea(box, shapes);
	const low = wide.length ? combine('and', wide, frame) : [];
	const high = low.length ? combine('minus', frame, low) : frame;
	const near = ramps.filter((r) => overlaps(r.box, pad(box, 0.5)));
	const at = (kind: Kind) => shapes.of.get(kind)?.at(box) ?? [];
	const gutter = () => {
		const edge = combine('minus', wide, grow(wide, -GUTTER));
		const beds = shapes.trams.at(box);
		return beds.length ? combine('minus', edge, beds) : edge;
	};
	const lower = share(low, LOWER, (k) => (k === 'gutter' ? gutter() : at(k))).own;
	const stones = wide.length ? combine('minus', grow(wide, KERB_STONE), wide) : [];
	const upper = share(high, UPPER, (k) => {
		if (k === 'kerb') return stones;
		if (k === 'tactile') return near.filter((r) => r.tactile).map(ribs);
		// The driven lines of the centre are sunken; what is left of them up here is a remainder.
		return at(k);
	}).own;
	const pieces: Piece[] = [];
	for (const [kind, paths] of lower)
		put(pieces, kind, paths, (x, z) => levelOf(kind) * depth(x, z));
	for (const [kind, paths] of upper) {
		const wet = levelOf(kind);
		for (const part of SET.includes(kind) ? [paths] : folded(paths, near))
			put(pieces, kind, part, (x, z) => (wet ? wet : -dip(near, x, z)));
	}
	return { pieces, walls: steps(box, low, upper, near) };
}

const PLAIN: { name: Kind }[] = [
	...(['rail', 'trambed', 'road', 'lane', 'cycle', 'gravel', 'setts', 'slabs', 'plates'] as const),
	...(['pool', 'rim', 'basin', 'river', 'pond', 'sand', 'grass', 'wood'] as const),
	...(['trail', 'yard', 'pavement'] as const)
].map((name) => ({ name }));

/** Metres by which an outline may be off out there: round corners need no point every few
 * centimetres where nobody sees a kerb, and the wide city has to fit into one frame. */
const ROUGH = 0.1;
/** Half the width of the strips between two roadways that are roadway too: the map draws each
 * carriageway by itself, and what is left between them is no pavement anybody could stand on. */
const SEAM = 0.85;

/** The shape of one kind out there, before those of more weight take their share of it. */
function outline(kind: Kind, box: Box, shapes: Shapes): Paths {
	const at = (k: Kind, where: Box) => shapes.of.get(k)?.at(where) ?? [];
	if (kind !== 'road') return clean(at(kind, box), ROUGH);
	const wide = pad(box, 3);
	const all = [...at('road', wide), ...at('trambed', wide)];
	if (!all.length) return [];
	const near = combine('and', combine('union', all), [boxPath(wide)]);
	return clean(close(near, SEAM), ROUGH);
}

/** Outside the centre and from afar there is no kerb: streets are cut from the level ground. */
function plain(box: Box, frame: Paths, shapes: Shapes): Cut {
	const pieces: Piece[] = [];
	const { own } = share(frame, PLAIN, (k) => outline(k, box, shapes));
	for (const [kind, paths] of own) {
		const level = SET.includes(kind) ? levelOf(kind) : 0;
		put(pieces, kind, paths, () => level);
	}
	return { pieces, walls: steps(box, [], own, []) };
}

function put(out: Piece[], kind: Kind, paths: Paths, lift: (x: number, z: number) => number): void {
	const tri = triangulate(paths);
	if (!tri.index.length) return;
	const heights: number[] = [];
	for (let i = 0; i < tri.xz.length; i += 2) heights.push(lift(tri.xz[i]!, tri.xz[i + 1]!));
	out.push({ kind, tri, lift: heights });
}

/** Cuts what lies on a ramp along its folds, so the slope has corners to hang from. */
function folded(paths: Paths, ramps: readonly Ramp[]): Paths[] {
	let rest = paths;
	const out: Paths[] = [];
	for (const ramp of ramps)
		for (const fold of folds(ramp)) {
			const part = combine('and', rest, [fold]);
			if (!part.length) continue;
			out.push(part);
			rest = combine('minus', rest, [fold]);
		}
	return rest.length ? [...out, rest] : out;
}

function steps(box: Box, low: Paths, upper: [Kind, Paths][], ramps: readonly Ramp[]): Wall[] {
	const out: Wall[] = [];
	const add = (edge: Edge, level: (x: number, z: number) => number, kind: Kind) => {
		const near = ramps.filter((r) => reaches(r.box, edge));
		const points = split(edge, near);
		for (let i = 1; i < points.length; i++) {
			const [a, b] = [points[i - 1]!, points[i]!];
			out.push({
				a,
				b,
				low: Math.min(level(...a), level(...b)),
				highA: -dip(near, ...a),
				highB: -dip(near, ...b),
				kind
			});
		}
	};
	for (const edge of borders(low, box)) add(edge, (x, z) => -KERB * depth(x, z), 'kerb');
	const round = upper.filter(([k]) => k === 'pool' || k === 'rim').flatMap(([, paths]) => paths);
	const top = levelOf('rim');
	for (const { a, b } of borders(combine('union', round), box))
		out.push({ a: b, b: a, low: -0.02, highA: top, highB: top, kind: 'rim' });
	// Foam lies on the river, so there is no bank between the two.
	const stream = upper.filter(([k]) => k === 'foam' || k === 'river').flatMap(([, paths]) => paths);
	const waters = upper.filter(([k]) => WET.includes(k) && k !== 'foam' && k !== 'river');
	if (stream.length) waters.push(['river', combine('union', stream)]);
	for (const [kind, paths] of waters) {
		const level = levelOf(kind);
		if (kind === 'pool')
			for (const { a, b } of borders(paths, box))
				out.push({ a, b, low: level, highA: top, highB: top, kind: 'rim' });
		else
			for (const edge of borders(paths, box))
				add(edge, () => level, kind === 'basin' ? 'rim' : 'bank');
	}
	return out;
}
const reaches = (b: Box, { a, b: c }: Edge) =>
	Math.min(a[0], c[0]) <= b.maxX &&
	Math.max(a[0], c[0]) >= b.minX &&
	Math.min(a[1], c[1]) <= b.maxZ &&
	Math.max(a[1], c[1]) >= b.minZ;
