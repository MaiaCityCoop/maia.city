// Where a trunk or a piece of street furniture may stand: beside the carriageway and out of every
// lane, track and gateway, a step from every wall. The map's own place counts; what is a little off
// moves to the nearest place that is free.
import { CORE, type Pt } from '../city/geo';
import type { HeightAt } from '../city/height';
import type { Walls } from '../city/outlines';
import type { Baked } from '../engine/parts';
import { BIKE, CAR } from '../engine/traffic/network/lanes';
import { buildPlan } from '../engine/traffic/network/plan';
import { SIZE, TRAM } from '../engine/traffic/sim/kinds';
import { rooted, type SurfaceAt } from './lies';

/** Things in cells of a grid, to ask what is near a point. */
export class Near<T> {
	private cells = new Map<string, T[]>();
	constructor(private size: number) {}
	add([x, z]: Pt, item: T): void {
		const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
		const cell = this.cells.get(key);
		if (cell) cell.push(item);
		else this.cells.set(key, [item]);
	}
	/** Everything in it, once. */
	all(): Set<T> {
		return new Set([...this.cells.values()].flat());
	}
	/** All within one cell's size of the point, and a few farther. */
	around([x, z]: Pt): T[] {
		const i = Math.floor(x / this.size);
		const j = Math.floor(z / this.size);
		const out: T[] = [];
		for (let a = i - 1; a <= i + 1; a++)
			for (let b = j - 1; b <= j + 1; b++) out.push(...(this.cells.get(`${a},${b}`) ?? []));
		return out;
	}
}

export type Edge = { a: Pt; b: Pt; half: number };
/** Puts a line into the grid under every cell it passes. */
export function lay(near: Near<Edge>, a: Pt, b: Pt, half: number): void {
	const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6) || 1;
	const edge = { a, b, half };
	for (let i = 0; i <= n; i++)
		near.add([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], edge);
}
/** From the nearest point of an edge to a point. */
export function away({ a, b }: Edge, [x, z]: Pt): Pt {
	const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
	const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
	const s = Math.min(Math.max(t, 0), 1);
	return [x - a[0] - dx * s, z - a[1] - dz * s];
}

/** Moves a trunk from the carriageway to its edge, or gives it up when it stands far inside. */
function besideRoad(at: Pt, roads: Near<Edge>): Pt | null {
	let p = at;
	for (let turn = 0; turn < 4; turn++) {
		const hit = roads.around(p).find((e) => Math.hypot(...away(e, p)) < e.half + 0.45);
		if (!hit) return Math.hypot(p[0] - at[0], p[1] - at[1]) < 3.2 ? p : null;
		const off = away(hit, p);
		const d = Math.hypot(...off) || 1e-3;
		const k = (hit.half + 0.5) / d;
		p = [p[0] + off[0] * (k - 1), p[1] + off[1] * (k - 1)];
	}
	return null;
}

/** Metres from the middle of a trunk to a wall: an old lime is 80 cm thick. */
const WALL = 0.5;
/** What a trunk may be moved by before it is another tree. */
const FAR = 3;

/** The bands vehicles sweep, turns at junctions included: every line the traffic itself drives. */
export function sweptBy(baked: Baked, height: HeightAt, walls: Walls): Near<Edge> {
	const plan = buildPlan(baked, height, (x, z, r) => walls.blocks(x, z, r));
	const out = new Near<Edge>(12);
	const { net, paths, rails, lanes, routes, buses } = plan;
	const halfOf = (i: number) => {
		if (i >= rails + routes.length) return SIZE.bus.width / 2;
		if (i >= rails) return TRAM.width / 2 + 0.1;
		const link = i < lanes ? null : net.links[i - lanes]!;
		if (link?.hidden) return 0;
		const { use } = link ?? net.lanes[i]!;
		return use & CAR ? 0.95 : use & BIKE ? 0.35 : 0;
	};
	const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	for (let i = 0; i < rails + routes.length + buses.length; i++) {
		const [half, long] = [halfOf(i), paths.length[i]!];
		if (!half) continue;
		const n = Math.max(Math.ceil(long / 1.5), 1);
		let last: Pt | null = null;
		for (let k = 0; k <= n; k++) {
			const { x, z } = paths.at(i, (long * k) / n, spot);
			if (last) lay(out, last, [x, z], half);
			last = [x, z];
		}
	}
	return out;
}

/** Side of the squares of the people's plan of the centre (people/floor.ts). */
const CELL = 0.5;
/** The squares of the centre that vehicles sweep though the ground there is paving, in rows of
 * squares: first column, row, how many. Turns cut corners, and lanes cross squares without a kerb. */
export function sweptPaving(swept: Near<Edge>, lies: SurfaceAt): Uint16Array {
	const rows = new Map<number, Set<number>>();
	for (const e of swept.all()) {
		const [i0, i1] = span(e.a[0], e.b[0], e.half, CORE.minX, CORE.maxX);
		const [j0, j1] = span(e.a[1], e.b[1], e.half, CORE.minZ, CORE.maxZ);
		for (let j = j0; j < j1; j++)
			for (let i = i0; i < i1; i++) {
				const at: Pt = [CORE.minX + (i + 0.5) * CELL, CORE.minZ + (j + 0.5) * CELL];
				if (rows.get(j)?.has(i) || Math.hypot(...away(e, at)) > e.half + CELL / 2) continue;
				if (rooted(lies, at, 0, 0)) rows.set(j, (rows.get(j) ?? new Set()).add(i));
			}
	}
	return new Uint16Array(
		[...rows].flatMap(([j, set]) =>
			[...set]
				.filter((i) => !set.has(i - 1))
				.flatMap((i) => {
					let n = 1;
					while (set.has(i + n)) n++;
					return [i, j, n];
				})
		)
	);
}
/** The squares between two ends, `half` more on both sides, inside the centre. */
const span = (a: number, b: number, half: number, low: number, high: number) => [
	Math.max(Math.floor((Math.min(a, b) - half - low) / CELL), 0),
	Math.min(Math.ceil((Math.max(a, b) + half - low) / CELL), (high - low) / CELL)
];

type Town = {
	lies: SurfaceAt;
	roads: Near<Edge>;
	/** What vehicles sweep (sweptBy). */
	swept: Near<Edge>;
	walls: Near<Edge>;
	/** Whether nothing is built over a place and no gateway leads through it. */
	open: (at: Pt) => boolean;
};
const near = (edges: Near<Edge>, at: Pt, room: number) =>
	edges.around(at).some((e) => Math.hypot(...away(e, at)) < e.half + room);

/** The nearest place to a point, up to `far` metres off, that passes. */
function nearest([x, z]: Pt, far: number, fits: (at: Pt) => boolean): Pt | null {
	for (let r = 0.25; r <= far; r += 0.25)
		for (let k = 0; k < 16; k++) {
			const a = (k * Math.PI) / 8;
			const p: Pt = [x + r * Math.cos(a), z + r * Math.sin(a)];
			if (fits(p)) return p;
		}
	return null;
}

/** Answers with the place a trunk gets, or null where there is none near enough. */
export function beside({ lies, roads, swept, walls, open }: Town): (at: Pt) => Pt | null {
	const fits = (at: Pt) =>
		open(at) &&
		!near(walls, at, WALL) &&
		!near(roads, at, 0.4) &&
		!near(swept, at, WALL) &&
		rooted(lies, at, 0.35, 0) !== null;
	return (at) => {
		const off = besideRoad(at, roads);
		const first = off && rooted(lies, off);
		if (first && fits(first)) return first;
		// Far inside a carriageway or a house it is the map that is wrong.
		if (!first || (!open(first) && !near(walls, first, 1))) return null;
		return nearest(first, FAR, fits);
	};
}

/** Answers with the place a mapped piece of furniture gets, `room` metres round its middle and
 * `half` as long. It stays where the map has it unless somebody drives there or something else
 * (`free`) stands there, and even then if no place is near. */
export function aside(
	{ lies, swept, walls, open }: Town,
	free: (at: Pt, half: number) => boolean
): (at: Pt, room: number, half: number) => Pt {
	return (at, room, half) => {
		if (!near(swept, at, room) && open(at) && free(at, half)) return at;
		const fits = (p: Pt) =>
			open(p) &&
			free(p, half) &&
			!near(swept, p, room) &&
			!near(walls, p, Math.min(room, 0.6)) &&
			rooted(lies, p, 0.35, 0) !== null;
		return nearest(at, 8, fits) ?? at;
	};
}
