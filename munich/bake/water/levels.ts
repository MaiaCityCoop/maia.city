// The height of the water in every cell: known along each stream's middle and in the lakes, evened
// out between them. A weir is a wall to this evening-out, so the water above and below it keeps
// its own height and falls in one step.
import type { Pt } from '../../city/geo';
import { within } from '../../city/outlines';
import type { HeightAt } from '../../city/height';
import { along, type Cells, cellAt, nearLines, xOf, zOf } from './cells';
import { meets, pointAt, type Run } from './courses';
import type { Places } from './bed';
import { LAKES } from './profile';
import type { Shapes } from './shapes';
import { solve } from './solve';

/** Which links between neighbours a weir cuts: bit 0 east, bit 1 south. */
export function cutsOf(cells: Cells, weirs: readonly Pt[][]): Uint8Array {
	const cut = new Uint8Array(cells.count);
	for (const weir of weirs)
		for (let k = 1; k < weir.length; k++) {
			const [a, b] = [weir[k - 1]!, weir[k]!];
			// A little longer than drawn, so that it meets the banks and the next field of the weir.
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const reach = k === 1 || k === weir.length - 1 ? 10 : 0.1;
			const [ux, uz] = [((b[0] - a[0]) / long) * reach, ((b[1] - a[1]) / long) * reach];
			const p: Pt = [a[0] - ux, a[1] - uz];
			const q: Pt = [b[0] + ux, b[1] + uz];
			along(p, q, 1.6, (c, r) => {
				const i = cells.at(c, r);
				if (i < 0) return;
				const here: Pt = [xOf(cells, i), zOf(cells, i)];
				if (meets(here, [here[0] + 1, here[1]], p, q) !== null) cut[i]! |= 1;
				if (meets(here, [here[0], here[1] + 1], p, q) !== null) cut[i]! |= 2;
			});
		}
	return cut;
}

/** Numbers each body of water that hangs together, streams and lakes alike; with `cut` the water
 * above a weir and the water below it are two. */
function bodies(
	cells: Cells,
	edge: Float32Array,
	cut?: Uint8Array
): { id: Int32Array; count: number } {
	// The neighbours are east, west, south, north; a weir is written down on its west or north side.
	const shut = (i: number, j: number, way: number) =>
		!!cut && !!((way % 2 ? cut[j]! : cut[i]!) & (way < 2 ? 1 : 2));
	const id = new Int32Array(cells.count).fill(-1);
	let count = 0;
	const stack: number[] = [];
	for (let s = 0; s < cells.count; s++) {
		if (id[s]! >= 0 || edge[s]! <= 0) continue;
		id[s] = count;
		stack.push(s);
		while (stack.length) {
			const i = stack.pop()!;
			for (const [way, next] of cells.next.entries()) {
				const j = next[i]!;
				if (j < 0 || id[j]! >= 0 || edge[j]! <= 0 || shut(i, j, way)) continue;
				id[j] = count;
				stack.push(j);
			}
		}
		count++;
	}
	return { id, count };
}

/** Which bodies without a stream of their own lie within a few metres of one that has. */
function besides(cells: Cells, id: Int32Array, fed: Uint8Array): Uint8Array {
	const out = new Uint8Array(fed.length);
	for (let i = 0; i < cells.count; i++) {
		const b = id[i]!;
		if (b < 0 || fed[b] || out[b]) continue;
		for (let r = -GAP; r <= GAP && !out[b]; r++)
			for (let c = -GAP; c <= GAP; c++) {
				const j = cells.at(cells.col[i]! + c, cells.row[i]! + r);
				if (j >= 0 && id[j]! >= 0 && fed[id[j]!]) out[b] = 1;
			}
	}
	return out;
}
const GAP = 5;

export function levelsOf(
	cells: Cells,
	edge: Float32Array,
	{ lakes, weirs }: Shapes,
	runs: readonly Run[],
	places: Places,
	height: HeightAt
): { level: Float32Array; cut: Uint8Array; lake: Uint8Array } {
	const known = new Uint8Array(cells.count);
	const level = new Float32Array(cells.count);
	const lake = new Uint8Array(cells.count);
	const cut = cutsOf(cells, weirs);
	// A pocket between two sills hangs together with nothing, so it keeps what it starts with.
	for (let i = 0; i < cells.count; i++) {
		const run = runs[places.run[i]!];
		if (run) level[i] = run.level[Math.min(Math.round(places.at[i]!), run.level.length - 1)]!;
	}
	for (const run of runs)
		for (let s = 0; s < run.level.length; s += 0.5) {
			const i = cellAt(cells, pointAt(run.line, run.far, s));
			if (i < 0 || run.falls.some((f) => Math.abs(f.at - s) < 1.2)) continue;
			known[i] = 1;
			level[i] = run.level[Math.floor(s)]!;
		}
	const { id, count } = bodies(cells, edge);
	const fed = new Uint8Array(count);
	const lowest = new Float32Array(count).fill(Infinity);
	for (let i = 0; i < cells.count; i++) {
		const b = id[i]!;
		if (b < 0) continue;
		if (known[i]) fed[b] = 1;
		if (edge[i]! < 1.5) lowest[b] = Math.min(lowest[b]!, height(xOf(cells, i), zOf(cells, i)));
	}
	const beside = besides(cells, id, fed);
	const named = LAKES.map((l) => ({ ...l, ring: lakes.find((r) => within(r, ...l.at)) }));
	for (let i = 0; i < cells.count; i++) {
		const b = id[i]!;
		const at = named.find((l) => l.ring && within(l.ring, xOf(cells, i), zOf(cells, i)));
		if (b < 0 || (!at && fed[b])) continue;
		const run = runs[places.run[i]!];
		if (!at && beside[b] && run) {
			// A pool that only a sill or a row of stones parts from the river stands as high as it.
			known[i] = 1;
			level[i] = run.level[Math.min(Math.round(places.at[i]!), run.level.length - 1)]!;
			continue;
		}
		lake[i] = 1;
		known[i] = 1;
		level[i] = at ? at.level : lowest[b]! - 0.45;
	}
	dammed(cells, edge, cut, places, known, level, height);
	const inside = (i: number, j: number) => edge[i]! > 0 && edge[j]! > 0;
	solve(cells, {
		known,
		value: level,
		pass: (i, j, way) => (inside(i, j) && !(cut[i]! & (1 << way)) ? 1 : 0)
	});
	// Water needs two or three metres to come down a sill; nothing in a river falls like a curtain.
	const sill = nearLines(cells, weirs, 3);
	soften(cells, level, (i) => (edge[i]! > 0 && sill[i]! < 2.2 ? 0.85 : 0), 7);
	spread(cells, edge, level);
	return { level, cut, lake };
}

/** A pond behind a weir that no stream with a name runs through stands a little below its banks. */
function dammed(
	cells: Cells,
	edge: Float32Array,
	cut: Uint8Array,
	places: Places,
	known: Uint8Array,
	level: Float32Array,
	height: HeightAt
): void {
	const { id, count } = bodies(cells, edge, cut);
	const [told, still] = [new Uint8Array(count), new Uint8Array(count)];
	const lowest = new Float32Array(count).fill(Infinity);
	for (let i = 0; i < cells.count; i++) {
		const b = id[i]!;
		if (b < 0) continue;
		if (known[i]) told[b] = 1;
		if (places.run[i]! < 0) still[b] = 1;
		if (edge[i]! < 1.5) lowest[b] = Math.min(lowest[b]!, height(xOf(cells, i), zOf(cells, i)));
	}
	for (let i = 0; i < cells.count; i++) {
		const b = id[i]!;
		if (b < 0 || told[b] || !still[b]) continue;
		known[i] = 1;
		level[i] = lowest[b]! - 0.45;
	}
}

/** Beyond the edge every value goes on as it is at the nearest cell inside. */
export function spread(cells: Cells, edge: Float32Array, ...values: Float32Array[]): void {
	const done = Uint8Array.from(edge, (e) => (e > 0 ? 1 : 0));
	for (let round = 0; round < 5; round++) {
		const fresh: number[] = [];
		for (let i = 0; i < cells.count; i++) {
			if (done[i]) continue;
			const near = cells.next.map((n) => n[i]!).filter((j) => j >= 0 && done[j] === 1);
			if (!near.length) continue;
			for (const v of values) v[i] = near.reduce((sum, j) => sum + v[j]!, 0) / near.length;
			fresh.push(i);
		}
		for (const i of fresh) done[i] = 1;
	}
}

/** Blurs `value` where `share` says so, a metre a round: a step becomes a slope. */
export function soften(
	cells: Cells,
	value: Float32Array,
	share: (i: number) => number,
	rounds: number
): void {
	const list: number[] = [];
	for (let i = 0; i < cells.count; i++) if (share(i) > 0) list.push(i);
	const fresh = new Float32Array(list.length);
	for (let round = 0; round < rounds; round++) {
		list.forEach((i, k) => {
			let [sum, all] = [value[i]!, 1];
			for (const next of cells.next) {
				const j = next[i]!;
				if (j < 0) continue;
				sum += value[j]!;
				all++;
			}
			fresh[k] = value[i]! + (sum / all - value[i]!) * share(i);
		});
		list.forEach((i, k) => (value[i] = fresh[k]!));
	}
}
