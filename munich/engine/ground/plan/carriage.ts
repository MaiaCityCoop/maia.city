// The sunken part of the ground: carriageways and tracks lie a kerb's height below the pavement.
// This works out where that area ends, where the kerb is lowered for people to cross, and the
// small walls that close the step.
import type { Box, Pt } from '../../../city/geo';
import {
	boundsOf,
	boxPath,
	combine,
	MM,
	overlaps,
	type Path,
	type Paths
} from '../../../bake/clip';
import { KERB, LOWERED } from '../kinds';
import { clean, close, pad, quad } from './shapes';

export type Shape = { box: Box; paths: Paths };
export const shapeOf = (paths: Paths): Shape => ({ box: boundsOf(paths), paths });

/** A border of an area; the area lies to its left, whatever it borders to its right. */
export type Edge = { a: Pt; b: Pt };
/** A lowered kerb: its middle, the way the kerb runs, and half its length. */
export type Ramp = { at: Pt; dir: Pt; half: number; box: Box; tactile: boolean };

/** The kerb rises over this length at both ends of a crossing, and over DEEP into the pavement. */
const WING = 0.8;
const DEEP = 1.2;

/** Finds shapes by place. */
export class Shelf {
	private cells = new Map<string, Shape[]>();
	constructor(
		readonly list: readonly Shape[],
		private readonly size = 64
	) {
		for (const shape of list)
			this.each(shape.box, (key) => {
				const cell = this.cells.get(key);
				if (cell) cell.push(shape);
				else this.cells.set(key, [shape]);
			});
	}

	private each(b: Box, call: (key: string) => void): void {
		for (let i = Math.floor(b.minX / this.size); i <= Math.floor(b.maxX / this.size); i++)
			for (let j = Math.floor(b.minZ / this.size); j <= Math.floor(b.maxZ / this.size); j++)
				call(`${i},${j}`);
	}

	/** All paths that may touch a box. */
	at(box: Box): Paths {
		const found = new Set<Shape>();
		this.each(box, (key) => {
			for (const s of this.cells.get(key) ?? []) if (overlaps(s.box, box)) found.add(s);
		});
		return [...found].flatMap((s) => s.paths);
	}
}

/** The sunken area within a box and a metre around it: strips narrower than a step are filled. */
export function sunken(shelf: Shelf, box: Box): Paths {
	const wide = pad(box, 3);
	const all = shelf.at(wide);
	if (!all.length) return [];
	const near = combine('and', combine('union', all), [boxPath(wide)]);
	return combine('and', clean(close(near, 0.55), 0.03), [boxPath(pad(box, 1))]);
}

const onFrame = (a: number, b: number, lo: number, hi: number) =>
	Math.abs(a - b) < 0.002 && (Math.abs(a - lo) < 0.002 || Math.abs(a - hi) < 0.002);

/** The borders of an area that are its own, not the frame of the cell it was cut by. */
export function borders(paths: Paths, box: Box): Edge[] {
	const out: Edge[] = [];
	for (const path of paths)
		for (let i = 0; i < path.length; i++) {
			const p = path[i]!;
			const q = path[(i + 1) % path.length]!;
			const a: Pt = [p.X / MM, p.Y / MM];
			const b: Pt = [q.X / MM, q.Y / MM];
			if (onFrame(a[0], b[0], box.minX, box.maxX) || onFrame(a[1], b[1], box.minZ, box.maxZ))
				continue;
			if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.004) out.push({ a, b });
		}
	return out;
}

export type Walk = { line: Pt[]; half: number; tactile: boolean };

/** Lowers the kerb wherever a way for people, bikes or a yard's cars crosses it. */
export function rampsOf(edges: readonly Edge[], walks: readonly Walk[]): Ramp[] {
	const grid = new Map<string, Edge[]>();
	const key = (x: number, z: number) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
	for (const e of edges)
		for (const k of new Set([key(...e.a), key(...e.b)])) {
			const list = grid.get(k);
			if (list) list.push(e);
			else grid.set(k, [e]);
		}
	const out: Ramp[] = [];
	const taken = new Map<string, Ramp[]>();
	for (const walk of walks)
		for (let i = 1; i < walk.line.length; i++) {
			const [p, q] = [walk.line[i - 1]!, walk.line[i]!];
			const near = new Set<Edge>();
			const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4) || 1;
			for (let k = 0; k <= n; k++) {
				const x = p[0] + ((q[0] - p[0]) * k) / n;
				const z = p[1] + ((q[1] - p[1]) * k) / n;
				for (const dx of [-4, 4])
					for (const dz of [-4, 4])
						for (const e of grid.get(key(x + dx, z + dz)) ?? []) near.add(e);
			}
			for (const e of near) {
				const at = crossing(p, q, e);
				if (at) add(out, taken, at, e, walk);
			}
		}
	return out;
}

function add(out: Ramp[], taken: Map<string, Ramp[]>, at: Pt, { a, b }: Edge, walk: Walk): void {
	const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const dir: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
	const [i, j] = [Math.floor(at[0] / 16), Math.floor(at[1] / 16)];
	for (let m = i - 1; m <= i + 1; m++)
		for (let n = j - 1; n <= j + 1; n++)
			for (const r of taken.get(`${m},${n}`) ?? [])
				if (Math.hypot(r.at[0] - at[0], r.at[1] - at[1]) < r.half + walk.half + 2 * WING + 0.2)
					return;
	const reach = walk.half + WING + DEEP;
	const box = pad({ minX: at[0], minZ: at[1], maxX: at[0], maxZ: at[1] }, reach);
	const ramp = { at, dir, half: walk.half, box, tactile: walk.tactile };
	out.push(ramp);
	const list = taken.get(`${i},${j}`);
	if (list) list.push(ramp);
	else taken.set(`${i},${j}`, [ramp]);
}

function crossing(p: Pt, q: Pt, { a, b }: Edge): Pt | null {
	const [rx, rz] = [q[0] - p[0], q[1] - p[1]];
	const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
	const across = rx * ez - rz * ex;
	// Nearly along the kerb is not across it.
	if (Math.abs(across) < 0.35 * Math.hypot(rx, rz) * Math.hypot(ex, ez)) return null;
	const t = ((a[0] - p[0]) * ez - (a[1] - p[1]) * ex) / across;
	const s = ((a[0] - p[0]) * rz - (a[1] - p[1]) * rx) / across;
	return t >= 0 && t <= 1 && s >= 0 && s <= 1 ? [p[0] + rx * t, p[1] + rz * t] : null;
}

/** Along the kerb, and into the pavement (which lies to the right of the edge). */
const local = (r: Ramp, x: number, z: number): Pt => [
	(x - r.at[0]) * r.dir[0] + (z - r.at[1]) * r.dir[1],
	(x - r.at[0]) * r.dir[1] - (z - r.at[1]) * r.dir[0]
];
const clamp = (v: number) => Math.min(Math.max(v, 0), 1);

/** How far the pavement dips at a point, in metres. */
export function dip(ramps: readonly Ramp[], x: number, z: number): number {
	let most = 0;
	for (const r of ramps) {
		const [s, t] = local(r, x, z);
		if (t < -1 || t > DEEP) continue;
		most = Math.max(most, clamp((r.half + WING - Math.abs(s)) / WING) * clamp(1 - t / DEEP));
	}
	return most * (KERB - LOWERED);
}

/** The three pieces a ramp is folded from: a slope, the flat middle, a slope. */
export function folds(r: Ramp): Path[] {
	const at = (s: number, t: number): Pt => [
		r.at[0] + r.dir[0] * s + r.dir[1] * t,
		r.at[1] + r.dir[1] * s - r.dir[0] * t
	];
	const piece = (s0: number, s1: number) =>
		quad(at(s0, -0.6), at(s1, -0.6), at(s1, DEEP), at(s0, DEEP));
	const [h, w] = [r.half, r.half + WING];
	return [piece(-w, -h), piece(-h, h), piece(h, w)];
}

/** The strip of ribbed slabs that tells a blind person where the kerb is lowered. */
export function ribs(r: Ramp): Path {
	const at = (s: number, t: number): Pt => [
		r.at[0] + r.dir[0] * s + r.dir[1] * t,
		r.at[1] + r.dir[1] * s - r.dir[0] * t
	];
	return quad(at(-r.half, 0.3), at(r.half, 0.3), at(r.half, 0.9), at(-r.half, 0.9));
}

/** Cuts an edge where a ramp begins, bends or ends, so the step follows the pavement above it. */
export function split({ a, b }: Edge, ramps: readonly Ramp[]): Pt[] {
	const cuts = [0, 1];
	for (const r of ramps) {
		const sa = local(r, ...a)[0];
		const sb = local(r, ...b)[0];
		for (const s of [-r.half - WING, -r.half, r.half, r.half + WING]) {
			const t = (s - sa) / (sb - sa);
			if (t > 0.001 && t < 0.999) cuts.push(t);
		}
	}
	return cuts
		.sort((p, q) => p - q)
		.map((t): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}
