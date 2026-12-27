// The water as cells of one square metre. Only cells in or beside the water are kept, each with
// its four neighbours, so every later step runs over one short list.
import type { Pt } from '../../city/geo';
import { FRAME } from './shapes';

const { minX, minZ, cols, rows } = FRAME;
/** Metres kept beyond the outline, so that a card can blend at the edge. */
const RIM = 2.6;

export type Cells = {
	count: number;
	/** Column and row of each cell; its middle lies half a metre further. */
	col: Uint16Array;
	row: Uint16Array;
	/** The cell at a column and row, or -1. */
	at: (c: number, r: number) => number;
	/** East, west, south, north; -1 where the list ends. */
	next: Int32Array[];
};
export const xOf = (cells: Cells, i: number) => minX + cells.col[i]! + 0.5;
export const zOf = (cells: Cells, i: number) => minZ + cells.row[i]! + 0.5;
export const cellAt = (cells: Cells, [x, z]: Pt) =>
	cells.at(Math.floor(x - minX), Math.floor(z - minZ));

type Visit = (c: number, r: number, off: number, side: number) => void;

/** Every cell within `reach` of a stretch from a to b, with its distance and side. */
export function along(a: Pt, b: Pt, reach: number, visit: Visit): void {
	const [ax, az, bx, bz] = [a[0] - minX, a[1] - minZ, b[0] - minX, b[1] - minZ];
	const long = Math.hypot(bx - ax, bz - az) || 1e-6;
	const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
	const c1 = Math.min(cols - 1, Math.ceil(Math.max(ax, bx) + reach));
	const r1 = Math.min(rows - 1, Math.ceil(Math.max(az, bz) + reach));
	for (let r = Math.max(0, Math.floor(Math.min(az, bz) - reach)); r <= r1; r++)
		for (let c = Math.max(0, Math.floor(Math.min(ax, bx) - reach)); c <= c1; c++) {
			const [px, pz] = [c + 0.5 - ax, r + 0.5 - az];
			const t = Math.min(Math.max(px * ux + pz * uz, 0), long);
			const off = Math.hypot(px - ux * t, pz - uz * t);
			if (off <= reach) visit(c, r, off, ux * pz - uz * px);
		}
}

const sides = (ring: readonly Pt[]) =>
	ring.map((a, i) => [a, ring[(i + 1) % ring.length]!] as const);

/** 1 for every cell whose middle lies inside the rings (holes are rings too). */
export function fill(rings: readonly Pt[][]): Uint8Array {
	const out = new Uint8Array(cols * rows);
	const crossings = new Map<number, number[]>();
	for (const ring of rings)
		for (const [a, b] of sides(ring)) {
			const [low, high] = a[1] < b[1] ? [a, b] : [b, a];
			const r1 = Math.min(rows - 1, Math.ceil(high[1] - minZ - 0.5) - 1);
			for (let r = Math.max(0, Math.ceil(low[1] - minZ - 0.5)); r <= r1; r++) {
				const t = (r + 0.5 + minZ - low[1]) / (high[1] - low[1]);
				const x = low[0] + (high[0] - low[0]) * t - minX;
				const row = crossings.get(r);
				if (row) row.push(x);
				else crossings.set(r, [x]);
			}
		}
	for (const [r, xs] of crossings) {
		xs.sort((p, q) => p - q);
		for (let k = 0; k + 1 < xs.length; k += 2) {
			const from = Math.max(0, Math.ceil(xs[k]! - 0.5));
			const to = Math.min(cols - 1, Math.ceil(xs[k + 1]! - 0.5) - 1);
			if (to >= from) out.fill(1, r * cols + from, r * cols + to + 1);
		}
	}
	return out;
}

export function cellsOf(rings: readonly Pt[][], inside = fill(rings)): Cells {
	const keep = inside.slice();
	for (const ring of rings)
		for (const [a, b] of sides(ring)) along(a, b, RIM, (c, r) => (keep[r * cols + c] = 1));
	const index = new Int32Array(cols * rows).fill(-1);
	let count = 0;
	for (let i = 0; i < keep.length; i++) if (keep[i]) index[i] = count++;
	const [col, row] = [new Uint16Array(count), new Uint16Array(count)];
	for (let i = 0; i < index.length; i++) {
		const at = index[i]!;
		if (at < 0) continue;
		col[at] = i % cols;
		row[at] = Math.floor(i / cols);
	}
	const at = (c: number, r: number) =>
		c < 0 || r < 0 || c >= cols || r >= rows ? -1 : index[r * cols + c]!;
	const next = [
		[1, 0],
		[-1, 0],
		[0, 1],
		[0, -1]
	].map(([dc, dr]) => Int32Array.from(col, (c, i) => at(c + dc!, row[i]! + dr!)));
	return { count, col, row, at, next };
}

/** Metres to the nearest of the rings' sides, positive inside, told up to `reach`. */
export function distance(cells: Cells, rings: readonly Pt[][], reach: number): Float32Array {
	const out = new Float32Array(cells.count).fill(reach);
	for (const ring of rings)
		for (const [a, b] of sides(ring))
			along(a, b, reach, (c, r, off) => {
				const i = cells.at(c, r);
				if (i >= 0 && off < out[i]!) out[i] = off;
			});
	const inside = fill(rings);
	for (let i = 0; i < out.length; i++)
		if (!inside[cells.row[i]! * cols + cells.col[i]!]) out[i] = -out[i]!;
	return out;
}

/** Metres to the nearest of some lines, up to `reach`. */
export function nearLines(cells: Cells, lines: readonly Pt[][], reach: number): Float32Array {
	const out = new Float32Array(cells.count).fill(reach);
	for (const line of lines)
		for (let k = 1; k < line.length; k++)
			along(line[k - 1]!, line[k]!, reach, (c, r, off) => {
				const i = cells.at(c, r);
				if (i >= 0 && off < out[i]!) out[i] = off;
			});
	return out;
}
