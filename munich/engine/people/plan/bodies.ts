// What stands in the way of somebody on foot in the centre, to the centimetre: the ways are laid
// round it once, so nobody has to be pushed aside while they walk.
import { CORE, type Pt } from '../../../city/geo';
import { readStands } from '../../lines';
import { uprights } from '../../lines/stops/solid';
import type { Kit } from '../../parts';
import { readPlots } from '../../plants/beds';
import { stemsIn } from '../../yards/court/trees';
import type { Thing } from '../catalog';
import type { Floor } from '../floor';
import { drives, type Spot, type Street } from '../streets';
import { made } from '../../render/queue';
import { KNEE, SIZE, trunkOf, YARD_TRUNK } from './sizes';

/** Side of the squares bodies are looked up by, and how far around a body one learns of it. */
const [CELL, REACH] = [2, 0.9] as const;
/** How deep one row of boxes in a hedge is. */
const ROW = 0.4;
const COLS = (CORE.maxX - CORE.minX) / CELL;
const ROWS = (CORE.maxZ - CORE.minZ) / CELL;

/** The squares where something is, in order; where the bodies of each begin; and the bodies. */
type Kept = { squares: Uint32Array; from: Uint32Array; bodies: Uint32Array };

/** Where a number lies in a row that is in order, or -1. */
function placeOf(row: Uint32Array, value: number): number {
	let [low, high] = [0, row.length - 1];
	while (low <= high) {
		const mid = (low + high) >> 1;
		if (row[mid] === value) return mid;
		if (row[mid]! < value) low = mid + 1;
		else high = mid - 1;
	}
	return -1;
}

export class Bodies {
	private head = new Int32Array(COLS * ROWS).fill(-1);
	private next: number[] = [];
	private body: number[] = [];
	/** Of each its middle, half its sides, and the way it is turned; a post has no second side. */
	private shape: number[] | Float32Array = [];
	private kept?: Kept;

	post(x: number, z: number, r: number): void {
		this.put([x, z, r, -1, 1, 0], r, r);
	}

	/** Half its breadth on its own x, half its depth, turned clockwise seen from above. */
	box(x: number, z: number, along: number, deep: number, turn: number): void {
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		const [ac, as] = [Math.abs(c), Math.abs(s)];
		this.put([x, z, along, deep, c, s], along * ac + deep * as, along * as + deep * ac);
	}

	/** Something with an outline of its own, as a hedge has: thin edges, and rows of boxes in them. */
	patch(rings: readonly (readonly Pt[])[]): void {
		let [low, high] = [Infinity, -Infinity];
		const edges: [Pt, Pt][] = [];
		for (const ring of rings)
			ring.forEach((a, i) => {
				const b = ring[(i + 1) % ring.length]!;
				const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
				edges.push([a, b]);
				[low, high] = [Math.min(low, a[1]), Math.max(high, a[1])];
				const [x, z] = [a[0] + dx / 2, a[1] + dz / 2];
				this.box(x, z, Math.hypot(dx, dz) / 2, 0.02, Math.atan2(dz, dx));
			});
		const cuts = (z: number) =>
			edges
				.filter(([a, b]) => a[1] > z !== b[1] > z)
				.map(([a, b]) => a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
				.sort((a, b) => a - b);
		for (let z = low + ROW / 2; z < high; z += ROW) {
			const at = cuts(z);
			for (let i = 0; i + 1 < at.length; i += 2) {
				const [a, b] = [at[i]!, at[i + 1]!];
				if (b - a > 0.3) this.box((a + b) / 2, z, (b - a) / 2, ROW / 2, 0);
			}
		}
	}

	private put(shape: number[], wide: number, long: number): void {
		if (this.kept) throw new Error('the plan of what stands rests: nothing more is put up in it');
		const [x, z] = shape as [number, number];
		const least = (v: number, low: number) => Math.max(Math.floor((v - low) / CELL), 0);
		const most = (v: number, low: number, end: number) =>
			Math.min(Math.floor((v - low) / CELL), end - 1);
		const [i0, i1] = [least(x - wide - REACH, CORE.minX), most(x + wide + REACH, CORE.minX, COLS)];
		const [j0, j1] = [least(z - long - REACH, CORE.minZ), most(z + long + REACH, CORE.minZ, ROWS)];
		// Far out nobody walks and nobody asks, and many trees stand there.
		if (i0 > i1 || j0 > j1) return;
		const at = this.shape.length;
		(this.shape as number[]).push(...shape);
		for (let i = i0; i <= i1; i++)
			for (let j = j0; j <= j1; j++) {
				this.next.push(this.head[j * COLS + i]!);
				this.body.push(at);
				this.head[j * COLS + i] = this.body.length - 1;
			}
	}

	/** Everything stands: from now on it is only asked, square by square where something is. A body
	 * was noted in every square its box touches; now only where it is near enough to be told of. */
	rest(): void {
		if (this.kept) return;
		const { head, next, body } = this;
		const corner = REACH + (CELL / 2) * Math.SQRT2 + 0.001;
		const squares: number[] = [];
		const from: number[] = [];
		const bodies: number[] = [];
		head.forEach((first, square) => {
			if (first < 0) return;
			const begin = bodies.length;
			const [x, z] = [(square % COLS) + 0.5, Math.floor(square / COLS) + 0.5];
			for (let k = first; k >= 0; k = next[k]!)
				if (this.far(body[k]!, CORE.minX + x * CELL, CORE.minZ + z * CELL) < corner)
					bodies.push(body[k]!);
			if (bodies.length === begin) return;
			squares.push(square);
			from.push(begin);
		});
		from.push(bodies.length);
		this.kept = {
			...{ squares: Uint32Array.from(squares), from: Uint32Array.from(from) },
			bodies: Uint32Array.from(bodies)
		};
		this.shape = Float32Array.from(this.shape);
		this.head = new Int32Array(0);
		this.next = this.body = [];
	}

	/** What it takes in memory. */
	get bytes(): number {
		const { kept, head, next, body, shape } = this;
		const flat = kept ? kept.squares.length + kept.from.length + kept.bodies.length : head.length;
		return flat * 4 + (next.length + body.length) * 8 + shape.length * (kept ? 4 : 8);
	}

	/** Metres to the nearest body, less than none inside of one, and at most REACH. */
	gap(x: number, z: number): number {
		const i = Math.floor((x - CORE.minX) / CELL);
		const j = Math.floor((z - CORE.minZ) / CELL);
		if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return REACH;
		let least: number = REACH;
		const { kept } = this;
		const square = j * COLS + i;
		const own = kept ? placeOf(kept.squares, square) : 0;
		if (own < 0) return REACH;
		// While things are being put up they hang on one another; at rest they lie in a row.
		let k = kept ? kept.from[own]! : this.head[square]!;
		const end = kept ? kept.from[own + 1]! : -1;
		for (; k !== end; k = kept ? k + 1 : this.next[k]!) {
			const b = kept ? kept.bodies[k]! : this.body[k]!;
			const d = this.far(b, x, z);
			if (d < least) least = d;
		}
		return least;
	}

	/** Metres from a place to one body, less than none inside of it. */
	private far(b: number, x: number, z: number): number {
		const { shape } = this;
		const dx = x - shape[b]!;
		const dz = z - shape[b + 1]!;
		const deep = shape[b + 3]!;
		if (deep < 0) return Math.sqrt(dx * dx + dz * dz) - shape[b + 2]!;
		const c = shape[b + 4]!;
		const s = shape[b + 5]!;
		const u = Math.abs(dx * c + dz * s) - shape[b + 2]!;
		const v = Math.abs(dz * c - dx * s) - deep;
		return u > 0 && v > 0 ? Math.sqrt(u * u + v * v) : Math.max(u, v);
	}

	/** Moves a place away from what is nearer than `need`; tells whether there was anything. */
	push(p: { x: number; z: number }, need: number): boolean {
		const own = this.gap(p.x, p.z);
		if (own >= need) return false;
		const dx = this.gap(p.x + 0.05, p.z) - this.gap(p.x - 0.05, p.z);
		const dz = this.gap(p.x, p.z + 0.05) - this.gap(p.x, p.z - 0.05);
		const size = Math.hypot(dx, dz) || 1;
		p.x += (dx / size) * (need - own + 0.02);
		p.z += (dz / size) * (need - own + 0.02);
		return true;
	}
}

/** Half the breadth of what drives there, by the kind of way. */
const DRIVEN: Readonly<Record<string, number>> = { 'rail-tram': 1.15, cycleway: 0.3 };

/** Half the breadth of a bus with its mirrors. */
const BUS = 1.45;
type Line = readonly Pt[];

/** The tracks, and the lanes over squares the floor knows no road on: nobody walks along on them.
 * Buses go through streets of people that no car may enter; their ways come by themselves. */
export const sweptBy = (streets: readonly Street[], floor: Floor, buses: readonly Line[] = []) =>
	made(sweeping(streets, floor, buses));

/** The same step by step, street by street. */
export function* sweeping(
	streets: readonly Street[],
	floor: Floor,
	buses: readonly Line[] = []
): Generator<void, Bodies> {
	const all = new Bodies();
	const known = new Set<string>();
	const along = (line: readonly Pt[], wide: number, rail: boolean) =>
		line.forEach((b, i) => {
			const a = line[i - 1];
			if (!a) return;
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const [x, z, long] = [a[0] + dx / 2, a[1] + dz / 2, Math.hypot(dx, dz)];
			if (!rail && !floor.walkable(x, z)) return;
			// Many lines drive through the same street.
			const key = `${x.toFixed(1)},${z.toFixed(1)},${wide}`;
			if (known.has(key)) return;
			known.add(key);
			all.box(x, z, long / 2, wide, Math.atan2(dz, dx));
		});
	for (const street of streets) {
		const wide = DRIVEN[street.kind] ?? (drives(street) ? 1 : 0);
		if (wide) along(street.line, wide, street.kind === 'rail-tram');
		yield;
	}
	for (const way of buses) {
		along(way, BUS, false);
		yield;
	}
	return all;
}

/** The basins of fountains and the plinths of statues, which others draw. */
const BASIN: Partial<Record<Spot['kind'], number>> = { fountain: 3.6, artwork: 1.2 };

/** Everything that stands in the centre: what the streets are furnished with, trunks and stops. */
export function* bodiesFor(
	things: readonly Thing[],
	spots: readonly Spot[],
	baked: Pick<Kit['baked'], 'props' | 'buildings' | 'lines'>
): Generator<void, Bodies> {
	const all = new Bodies();
	for (const { kind, x, z, heading } of things) {
		const size = SIZE[kind];
		if (!size) continue;
		if (size.length === 2) all.post(x, z, size[0]);
		else {
			const back = size[3];
			all.box(
				x - Math.sin(heading) * back,
				z + Math.cos(heading) * back,
				size[0],
				size[1],
				heading
			);
		}
	}
	for (const { kind, x, z } of spots) if (BASIN[kind]) all.post(x, z, BASIN[kind]!);
	const { at, trees } = baked.props.arrays as Record<string, ArrayLike<number>>;
	yield;
	for (let i = 0; at && trees && i < trees.length / 3; i++) {
		all.post(at[i * 3 + 1]! / 100, at[i * 3 + 2]! / 100, trunkOf(trees[i * 3 + 1]! / 10));
		if (i % 1024 === 1023) yield;
	}
	for (const { x, z } of stemsIn(baked.buildings?.arrays ?? {})) all.post(x, z, YARD_TRUNK);
	yield;
	const plots = baked.props.arrays.plots ? readPlots(baked.props.arrays) : [];
	for (const [i, { kind, tall, rings }] of plots.entries()) {
		if (kind === 'hedge' && tall >= KNEE) all.patch(rings);
		if (i % 32 === 31) yield;
	}
	for (const { x, z, r } of baked.lines ? uprights(readStands(baked.lines)) : []) all.post(x, z, r);
	return all;
}
