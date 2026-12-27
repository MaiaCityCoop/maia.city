// The shape of the shores. The bake knows where stone, gravel and grass begin; how a shore of each
// kind runs down into the water is said here: aprons slope like a beach, rubble lies in a rounded
// back, grown banks roll over and break off at the foot, and no line of water is ruled.
import { CELLS, TILE } from './file';
import type { Sheet } from './sheet';

/** Metres of rise per metre on a laid apron, and the most it stands over the water. */
const RAMP = 0.11;
const TOP = 1.1;
/** The mark of heaped rubble among the stones; 1 is masonry (see glsl/shore.ts). */
export const HEAPED = 0.86;
/** Up to this share of its cells beside the land a stretch of stone counts as lying in the river. */
const FREE = 0.12;

const dice = (i: number, j: number, salt: number): number => {
	const v = Math.sin(i * 127.1 + j * 311.7 + salt * 74.7) * 43758.5453;
	return (v - Math.floor(v)) * 2 - 1;
};
/** Smooth hills and hollows, -1..1, `size` metres apart; the same on every visit. */
export function unrest(x: number, z: number, size: number, salt: number): number {
	const [u, v] = [x / size, z / size];
	const [i, j] = [Math.floor(u), Math.floor(v)];
	const [a, b] = [u - i, v - j];
	const [f, g] = [a * a * (3 - 2 * a), b * b * (3 - 2 * b)];
	const north = dice(i, j, salt) * (1 - f) + dice(i + 1, j, salt) * f;
	return north * (1 - g) + (dice(i, j + 1, salt) * (1 - f) + dice(i + 1, j + 1, salt) * f) * g;
}

/** 0 where grass grows on a bank, 1 where feet, dogs and the river have worn it down to earth. */
export function wornAt(x: number, z: number): number {
	const v = unrest(x, z, 7.5, 12) * 0.7 + unrest(x, z, 2.7, 13) * 0.45;
	return Math.min(Math.max((v - 0.26) / 0.3, 0), 1);
}
/** Told to the shader as a trace of stone, less than any gravel has (see glsl/shore.ts). */
export const WORN = 0.14;

/** Column and row of a cell in the whole frame. */
type Spot = { c: number; r: number };
const spotOf = (sheet: Sheet, i: number): Spot => {
	const t = sheet.tiles[Math.floor(i / CELLS)]!;
	const { wide } = sheet.meta;
	const k = i % CELLS;
	return { c: (t % wide) * TILE + (k % TILE), r: Math.floor(t / wide) * TILE + (k >> 5) };
};
const AROUND = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
	[1, 1],
	[1, -1],
	[-1, 1],
	[-1, -1]
] as const;

/** Connected stretches of laid stone, each as a list of cells. */
function stretches(sheet: Sheet, laid: (i: number) => boolean): number[][] {
	const seen = new Uint8Array(sheet.fields.bed.length);
	const out: number[][] = [];
	for (let i = 0; i < seen.length; i++) {
		if (seen[i] || !laid(i)) continue;
		const cells = [i];
		seen[i] = 1;
		for (let k = 0; k < cells.length; k++) {
			const { c, r } = spotOf(sheet, cells[k]!);
			for (const [dc, dr] of AROUND) {
				const j = sheet.index(c + dc, r + dr);
				if (j < 0 || seen[j] || !laid(j)) continue;
				seen[j] = 1;
				cells.push(j);
			}
		}
		out.push(cells);
	}
	return out;
}

/** Metres from each cell of a stretch to the nearest open water, handed on from cell to cell. */
function fromWater(sheet: Sheet, cells: readonly number[]): Map<number, number> {
	const { edge } = sheet.fields;
	const own = new Set(cells);
	const from = new Map<number, Spot>();
	const far = new Map<number, number>();
	const wave: number[] = [];
	const offer = (i: number, at: Spot, source: Spot) => {
		const off = Math.hypot(at.c - source.c, at.r - source.r) - 0.5;
		if (off >= (far.get(i) ?? Infinity) - 1e-3) return;
		far.set(i, off);
		from.set(i, source);
		wave.push(i);
	};
	for (const i of cells) {
		const at = spotOf(sheet, i);
		for (const [dc, dr] of AROUND) {
			const j = sheet.index(at.c + dc, at.r + dr);
			if (j >= 0 && !own.has(j) && edge[j]! > 0) offer(i, at, { c: at.c + dc, r: at.r + dr });
		}
	}
	for (let k = 0; k < wave.length; k++) {
		const i = wave[k]!;
		const { c, r } = spotOf(sheet, i);
		for (const [dc, dr] of AROUND) {
			const j = sheet.index(c + dc, r + dr);
			if (own.has(j)) offer(j, { c: c + dc, r: r + dr }, from.get(i)!);
		}
	}
	return far;
}

/** Aprons get their slope, and what lies free in the river its rounded back of rubble. */
export function layStone(sheet: Sheet): void {
	const { bed, edge, stony } = sheet.fields;
	const { minX, minZ } = sheet.meta;
	const laid = stony.map((s, i) => (s > 0.9 && edge[i]! > 0 ? 1 : 0));
	for (const cells of stretches(sheet, (i) => laid[i] === 1)) {
		const beside = cells.filter((i) => edge[i]! < 2).length;
		const free = beside < cells.length * FREE;
		const far = fromWater(sheet, cells);
		for (const i of cells) {
			const { c, r } = spotOf(sheet, i);
			const [x, z] = [minX + c, minZ + r];
			const off = far.get(i) ?? TOP / RAMP;
			const lump = 0.09 * unrest(x, z, 6, 2) + (free ? 0.12 * unrest(x, z, 2.6, 3) : 0);
			bed[i] = free
				? -0.12 + 1.15 * (1 - Math.exp(-off / 1.9)) + lump * Math.min(off, 1)
				: Math.min(-0.14 + off * RAMP, TOP) + lump * Math.min(off / 3, 1);
			if (free) stony[i] = HEAPED;
		}
	}
}

/** The flat shores of the Isar: humps and hollows a stride wide, so that the water frays. */
export function frayGravel(sheet: Sheet): void {
	const { bed, edge, stony, swing } = sheet.fields;
	const { minX, minZ } = sheet.meta;
	for (let i = 0; i < bed.length; i++) {
		if (edge[i]! < 1 || stony[i]! > 0.75 || swing[i]! < 0.5) continue;
		const near = 1 - Math.min(Math.abs(bed[i]!) / 0.4, 1);
		if (near <= 0) continue;
		const { c, r } = spotOf(sheet, i);
		const [x, z] = [minX + c, minZ + r];
		bed[i]! += near * (0.13 * unrest(x, z, 3.1, 5) + 0.1 * unrest(x, z, 8.5, 6));
	}
}

/**
 * Metres a grown bank stands over the water, `out` metres in from the outline of the land, which
 * lies `high` over it: the lawn rolls over, falls ever steeper, and breaks off in bays. `bank` is
 * how many metres it would run for each metre it falls.
 */
export function bankHigh(x: number, z: number, out: number, high: number, bank: number): number {
	if (out <= 0 || high <= 0) return high - out / bank;
	const bays = 1 + 0.34 * unrest(x, z, 4.6, 8) + 0.22 * unrest(x, z, 1.9, 9);
	const foot = Math.max(high * bank * (bank > 1 ? 0.85 : 1.25) * bays, 0.35);
	const t = out / foot;
	return t < 1 ? high * (1 - t ** 1.7) : -(out - foot) / bank;
}
