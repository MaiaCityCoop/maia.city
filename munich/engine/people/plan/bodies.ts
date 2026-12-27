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
import { KNEE, SIZE, trunkOf, YARD_TRUNK } from './sizes';

/** Side of the squares bodies are looked up by, and how far around a body one learns of it. */
const [CELL, REACH] = [2, 0.9] as const;
/** How deep one row of boxes in a hedge is. */
const ROW = 0.4;
const COLS = (CORE.maxX - CORE.minX) / CELL;
const ROWS = (CORE.maxZ - CORE.minZ) / CELL;

export class Bodies {
	private readonly head = new Int32Array(COLS * ROWS).fill(-1);
	private readonly next: number[] = [];
	private readonly body: number[] = [];
	/** Of each its middle, half its sides, and the way it is turned; a post has no second side. */
	private readonly shape: number[] = [];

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
		const [x, z] = shape as [number, number];
		const at = this.shape.length;
		this.shape.push(...shape);
		const cell = (v: number, low: number) => Math.floor((v - low) / CELL);
		const [i0, i1] = [cell(x - wide - REACH, CORE.minX), cell(x + wide + REACH, CORE.minX)];
		const [j0, j1] = [cell(z - long - REACH, CORE.minZ), cell(z + long + REACH, CORE.minZ)];
		for (let i = Math.max(i0, 0); i <= Math.min(i1, COLS - 1); i++)
			for (let j = Math.max(j0, 0); j <= Math.min(j1, ROWS - 1); j++) {
				this.next.push(this.head[j * COLS + i]!);
				this.body.push(at);
				this.head[j * COLS + i] = this.body.length - 1;
			}
	}

	/** Metres to the nearest body, less than none inside of one, and at most REACH. */
	gap(x: number, z: number): number {
		const i = Math.floor((x - CORE.minX) / CELL);
		const j = Math.floor((z - CORE.minZ) / CELL);
		if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return REACH;
		const { shape } = this;
		let least: number = REACH;
		for (let k = this.head[j * COLS + i]!; k >= 0; k = this.next[k]!) {
			const b = this.body[k]!;
			const dx = x - shape[b]!;
			const dz = z - shape[b + 1]!;
			const deep = shape[b + 3]!;
			let d: number;
			if (deep < 0) d = Math.sqrt(dx * dx + dz * dz) - shape[b + 2]!;
			else {
				const c = shape[b + 4]!;
				const s = shape[b + 5]!;
				const u = Math.abs(dx * c + dz * s) - shape[b + 2]!;
				const v = Math.abs(dz * c - dx * s) - deep;
				d = u > 0 && v > 0 ? Math.sqrt(u * u + v * v) : Math.max(u, v);
			}
			if (d < least) least = d;
		}
		return least;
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

/** The tracks, and the lanes over squares the floor knows no road on: nobody walks along on them. */
export function sweptBy(streets: readonly Street[], floor: Floor): Bodies {
	const all = new Bodies();
	for (const street of streets) {
		const wide = DRIVEN[street.kind] ?? (drives(street) ? 1 : 0);
		if (!wide) continue;
		street.line.forEach((b, i) => {
			const a = street.line[i - 1];
			if (!a) return;
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const [x, z, long] = [a[0] + dx / 2, a[1] + dz / 2, Math.hypot(dx, dz)];
			if (street.kind !== 'rail-tram' && !floor.walkable(x, z)) return;
			all.box(x, z, long / 2, wide, Math.atan2(dz, dx));
		});
	}
	return all;
}

/** The basins of fountains and the plinths of statues, which others draw. */
const BASIN: Partial<Record<Spot['kind'], number>> = { fountain: 3.6, artwork: 1.2 };

/** Everything that stands in the centre: what the streets are furnished with, trunks and stops. */
export function bodiesFor(
	things: readonly Thing[],
	spots: readonly Spot[],
	baked: Pick<Kit['baked'], 'props' | 'buildings' | 'lines'>
): Bodies {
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
	for (let i = 0; at && trees && i < trees.length / 3; i++)
		all.post(at[i * 3 + 1]! / 100, at[i * 3 + 2]! / 100, trunkOf(trees[i * 3 + 1]! / 10));
	for (const { x, z } of stemsIn(baked.buildings?.arrays ?? {})) all.post(x, z, YARD_TRUNK);
	for (const { kind, tall, rings } of baked.props.arrays.plots ? readPlots(baked.props.arrays) : [])
		if (kind === 'hedge' && tall >= KNEE) all.patch(rings);
	for (const { x, z, r } of baked.lines ? uprights(readStands(baked.lines)) : []) all.post(x, z, r);
	return all;
}
