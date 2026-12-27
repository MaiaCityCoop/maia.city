// How much room the houses leave: the map rarely says how wide a street is, but it knows both
// house fronts. A carriageway takes its share of the gap and never runs into a wall.
import type { Pt } from '../../../city/geo';
import { polygonsOf, type Row, rows } from '../../../bake/source';
import { along, lengthOf } from './shapes';

type Edge = [Pt, Pt];
const CELL = 16;
/** Farther than this a wall no longer shapes the street. */
const SIGHT = 32;

/** The outer walls that reach the ground, as plain rings. */
export function footprints(): Pt[][] {
	const grounded = (row: Row) =>
		!row.is_underground && Number(row.min_height ?? 0) < 2 && Number(row.min_floor ?? 0) < 1;
	return rows('building')
		.filter(grounded)
		.flatMap((row) => polygonsOf(row.geometry).map((rings) => rings[0]!));
}

export class Fronts {
	private cells = new Map<string, Edge[]>();

	constructor(readonly rings: readonly Pt[][]) {
		for (const ring of rings)
			for (let i = 1; i < ring.length; i++) this.put([ring[i - 1]!, ring[i]!]);
	}

	private put(edge: Edge): void {
		const [[ax, az], [bx, bz]] = edge;
		for (let i = cell(Math.min(ax, bx)); i <= cell(Math.max(ax, bx)); i++)
			for (let j = cell(Math.min(az, bz)); j <= cell(Math.max(az, bz)); j++) {
				const list = this.cells.get(`${i},${j}`);
				if (list) list.push(edge);
				else this.cells.set(`${i},${j}`, [edge]);
			}
	}

	near([x, z]: Pt, reach: number): Set<Edge> {
		const out = new Set<Edge>();
		for (let i = cell(x - reach); i <= cell(x + reach); i++)
			for (let j = cell(z - reach); j <= cell(z + reach); j++)
				for (const edge of this.cells.get(`${i},${j}`) ?? []) out.add(edge);
		return out;
	}

	/** Metres to the first wall in a direction, or Infinity. */
	ahead(from: Pt, [dx, dz]: Pt, reach = SIGHT): number {
		let best = Infinity;
		const middle: Pt = [from[0] + (dx * reach) / 2, from[1] + (dz * reach) / 2];
		for (const [[ax, az], [bx, bz]] of this.near(middle, reach / 2)) {
			const [ex, ez] = [bx - ax, bz - az];
			const across = dx * ez - dz * ex;
			if (Math.abs(across) < 1e-9) continue;
			const t = ((ax - from[0]) * ez - (az - from[1]) * ex) / across;
			const s = ((ax - from[0]) * dz - (az - from[1]) * dx) / across;
			if (t >= 0 && t < best && t <= reach && s >= 0 && s <= 1) best = t;
		}
		return best;
	}
}
const cell = (v: number) => Math.floor(v / CELL);

export type Room = {
	/** From front to front, and from the middle line to the nearer front; Infinity in the open. */
	gap: number;
	side: number;
};

/** The room along a line: the narrowest it gets, but for the odd bay window or stair. */
export function roomAlong(line: readonly Pt[], fronts: Fronts): Room {
	const gaps: number[] = [];
	const sides: number[] = [];
	const step = Math.max(2, Math.min(5, lengthOf(line) / 6));
	for (const { at, dir } of along(line, step, step / 2)) {
		const right = fronts.ahead(at, [-dir[1], dir[0]]);
		const left = fronts.ahead(at, [dir[1], -dir[0]]);
		// Under an archway or inside a passage both walls touch the line; that says nothing.
		if (Math.min(left, right) < 0.7) continue;
		gaps.push(left + right);
		sides.push(Math.min(left, right));
	}
	return { gap: low(gaps), side: low(sides) };
}

function low(list: number[]): number {
	if (!list.length) return Infinity;
	list.sort((a, b) => a - b);
	return list[Math.floor(list.length * 0.15)]!;
}
