// What lies under the water and between it and the land: how deep the bed is, gravel banks that
// rise out of it, the stone aprons before the bridges, and how the banks are built. Heights are
// told from the water's own level, up is positive, so the same bed serves high and low water.
import type { Pt } from '../../city/geo';
import { hash } from '../source';
import { along, type Cells, distance, nearLines, xOf, zOf } from './cells';
import { project, type Run } from './courses';
import { DEEP, LAKES, WALLED } from './profile';
import { soften } from './levels';
import type { Shapes } from './shapes';

/** How a bank is built: metres it runs inland for each metre it rises; 0 is an upright wall. */
export const WALL = 0;
export const STEEP = 0.7;
export const GENTLE = 1.5;
export const LAKESIDE = 1.15;

/** Which stream a cell belongs to, how far down it, and on which side of its middle. */
export type Places = { run: Int16Array; at: Float32Array; side: Float32Array; half: Float32Array };

const BIN = 4;
export const binOf = (at: number) => Math.floor(at / BIN);

export function placesOf(cells: Cells, edge: Float32Array, runs: readonly Run[]): Places {
	const run = new Int16Array(cells.count).fill(-1);
	const at = new Float32Array(cells.count);
	const side = new Float32Array(cells.count);
	const near = new Float32Array(cells.count).fill(Infinity);
	runs.forEach(({ line, far, name }, r) => {
		const reach = name.includes('Isar') ? 90 : 26;
		for (let k = 1; k < line.length; k++) {
			const [a, b] = [line[k - 1]!, line[k]!];
			const long = far[k]! - far[k - 1]!;
			along(a, b, reach, (c, w, off, across) => {
				const i = cells.at(c, w);
				if (i < 0 || off >= near[i]!) return;
				const [px, pz] = [xOf(cells, i) - a[0], zOf(cells, i) - a[1]];
				const t = (px * (b[0] - a[0]) + pz * (b[1] - a[1])) / long;
				near[i] = off;
				run[i] = r;
				at[i] = far[k - 1]! + Math.min(Math.max(t, 0), long);
				side[i] = Math.sign(across) * off;
			});
		}
	});
	const wide = runs.map((r) => new Float32Array(binOf(r.far.at(-1)!) + 1));
	for (let i = 0; i < cells.count; i++)
		if (run[i]! >= 0 && edge[i]! > 0) wide[run[i]!]![binOf(at[i]!)]! += 1 / BIN;
	const half = Float32Array.from(run, (r, i) => {
		if (r < 0) return 10;
		const bins = wide[r]!;
		const b = binOf(at[i]!);
		let [sum, all] = [0, 0];
		for (let k = Math.max(0, b - 2); k <= Math.min(bins.length - 1, b + 2); k++, all++)
			sum += bins[k]!;
		return Math.max(sum / all / 2, 1.2);
	});
	return { run, at, side, half };
}

/** Smooth hills and hollows, -1..1, `size` metres apart; the same for every bake. */
export function lumps(x: number, z: number, size: number, salt: number): number {
	const [u, v] = [x / size, z / size];
	const [i, j] = [Math.floor(u), Math.floor(v)];
	const [f, g] = [u - i, v - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
	const at = (a: number, b: number) => hash(`${a},${b}`, salt) * 2 - 1;
	return (
		(at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) +
		(at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
	);
}

const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

/** The map once ended here in the south, and its Isar began there. */
const [ENDED, BEGAN]: [number, Pt] = [2432, [-1290.77, 3350.47]];
/** Where each stream's row of pools is counted from: a map that grows upstream leaves them, and
 * the currents over them, where they are. */
function poolsOf(runs: readonly Run[]): { from: number; salt: number }[] {
	const old = (run: Run) => run.line.some(([, z]) => z < ENDED);
	return runs.map((run, r) => {
		const [far, off] = project(run.line, run.far, BEGAN);
		return { from: off < 1 ? far : 0, salt: runs.slice(0, r).filter(old).length * 91 };
	});
}

type Ask = {
	cells: Cells;
	edge: Float32Array;
	shapes: Shapes;
	runs: readonly Run[];
	places: Places;
	lake: Uint8Array;
};
export type Bed = {
	bed: Float32Array;
	bank: Float32Array;
	/** 0 is earth and turf, 0.5 gravel, 1 dressed stone. */
	stony: Float32Array;
	weir: Float32Array;
};

/** Mean depth of a stream here: its own, or that of a dammed stretch, eased in over 80 m. */
function meanDepth(run: Run, x: number, z: number): number {
	let depth = run.depth;
	if (run.name !== 'Isar') return depth;
	for (const d of DEEP) {
		const in_ = clamp((d.reach + 80 - Math.hypot(x - d.near[0], z - d.near[1])) / 80, 0, 1);
		depth = Math.max(depth, run.depth + (d.depth - run.depth) * in_);
	}
	return depth;
}

export function bedOf({ cells, edge, shapes, runs, places, lake }: Ask): Bed {
	const n = cells.count;
	const [bed, bank, stony] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
	const gravel = distance(cells, shapes.gravel, 24);
	const apron = distance(cells, shapes.aprons, 6);
	const wall = nearLines(cells, shapes.walls, 7);
	const weir = nearLines(cells, shapes.weirs, 16);
	const pier = nearLines(
		cells,
		shapes.piers.map((ring) => [...ring, ring[0]!]),
		4
	);
	const lakeDeep = LAKES[0]!.depth;
	const pools = poolsOf(runs);
	for (let i = 0; i < n; i++) {
		const [x, z] = [xOf(cells, i), zOf(cells, i)];
		const e = Math.max(edge[i]!, 0);
		const run = lake[i] ? undefined : runs[places.run[i]!];
		const big = !!run?.name.includes('Isar');
		let deep: number;
		if (run) {
			const mean = meanDepth(run, x, z);
			const half = places.half[i]!;
			const across = 1 - (1 - clamp(e / (half * (big ? 0.75 : 0.45)), 0, 1)) ** 2;
			// Pools and riffles follow each other, and the deep line wanders from bank to bank.
			const { from, salt } = pools[places.run[i]!]!;
			const at = places.at[i]! - from;
			const pool = 1 + 0.45 * lumps(at, salt, big ? 46 : 17, 3);
			const line = 1 + 0.35 * clamp(places.side[i]! / half, -1, 1) * lumps(at, 7, 110, 5);
			deep = mean * 1.2 * across * pool * line * (1 + 0.22 * lumps(x, z, 7, 11));
		} else {
			const most = lake[i] && edge[i]! > 0 ? lakeDeep : 1;
			deep = most * (1 - Math.exp(-e / 6)) * (1 + 0.15 * lumps(x, z, 19, 13));
		}
		const g = gravel[i]!;
		if (g > -24) deep = Math.min(deep, 0.02 + Math.max(-g, 0) * 0.075);
		if (weir[i]! < 5) deep = Math.min(deep, 0.16 + 0.22 * weir[i]!);
		bed[i] = -Math.max(deep, 0.03);
		stony[i] = lake[i] ? 0 : 0.5;
		if (g > 0) {
			const top = 0.34 + 0.24 * lumps(x, z, 23, 17);
			bed[i] = Math.min(g * 0.055, top) + 0.07 * lumps(x, z, 5, 19) * Math.min(g / 4, 1);
		}
		const a = apron[i]!;
		if (a > -1) {
			bed[i] = Math.max(bed[i]!, Math.min(0.95, a * 0.8 - 0.1));
			stony[i] = 0.5 + 0.5 * clamp(a + 1, 0, 1);
		}
		const [from, to] = (run && WALLED[run.name]) || [1, 0];
		const held = places.at[i]! >= from && places.at[i]! <= to;
		const quay = held || pier[i]! < 3.5 || (wall[i]! < 6 && (big || wall[i]! < 3.5));
		bank[i] = quay ? WALL : big ? GENTLE : lake[i] ? LAKESIDE : STEEP;
	}
	inherit(cells, edge, bank);
	// A bank does not change from wall to slope within one metre.
	soften(cells, bank, () => 1, 3);
	soften(cells, bed, (i) => (gravel[i]! > -6 || edge[i]! < 4 ? 0.6 : 0), 3);
	seamless(cells, places, bed);
	return { bed, bank, stony, weir };
}

/** Further out a cell has the kind of bank it would reach first, not the one that starts here. */
function inherit(cells: Cells, edge: Float32Array, bank: Float32Array): void {
	const inner: number[] = [];
	for (let i = 0; i < cells.count; i++) if (edge[i]! > 1.5 && edge[i]! < 11.9) inner.push(i);
	inner.sort((a, b) => edge[a]! - edge[b]!);
	for (const i of inner) {
		let from = i;
		for (const next of cells.next) {
			const j = next[i]!;
			if (j >= 0 && edge[j]! < edge[from]!) from = j;
		}
		bank[i] = bank[from]!;
	}
}

/** Where two streams meet, one bed goes over into the other instead of ending in an edge. */
function seamless(cells: Cells, { run }: Places, bed: Float32Array): void {
	const seam = Float32Array.from(run, (r, i) =>
		cells.next.some((n) => n[i]! >= 0 && run[n[i]!] !== r) ? 1 : 0
	);
	soften(cells, seam, () => 1, 14);
	soften(cells, bed, (i) => Math.min(seam[i]! * 30, 1), 24);
}

export type Prop = { kind: 'stone' | 'drift' | 'willow'; x: number; z: number; size: number };

/** Boulders in the shallows, driftwood along the high-water line, willows on the oldest gravel. */
export function propsOf({ cells, edge, shapes, runs, places }: Ask, bed: Float32Array): Prop[] {
	const gravel = distance(cells, shapes.gravel, 24);
	const out: Prop[] = [];
	for (let i = 0; i < cells.count; i++) {
		const run = runs[places.run[i]!];
		if (!run?.name.includes('Isar') || edge[i]! < 1) continue;
		const [x, z] = [xOf(cells, i), zOf(cells, i)];
		const dice = hash(`${x},${z}`, 29);
		const pick = hash(`${x},${z}`, 31);
		const g = gravel[i]!;
		const place = { x: x + pick - 0.5, z: z + dice * 40 - Math.floor(dice * 40) - 0.5 };
		if (g > 4 && dice < 0.012) out.push({ kind: 'willow', ...place, size: 0.7 + pick * 1.6 });
		else if (g > 1 && dice > 0.9965) out.push({ kind: 'drift', ...place, size: 0.8 + pick * 3 });
		else if (bed[i]! < 0.4 && bed[i]! > -0.6 && dice > 0.03 && dice < 0.036 + (g > -3 ? 0.006 : 0))
			out.push({ kind: 'stone', ...place, size: 0.25 + pick ** 3 * 0.95 });
	}
	return out;
}
