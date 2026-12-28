// The houses of the whole city as walls and roofs, out of the same small file the far houses are
// drawn from: corners on a grid of a metre. The eye that hovers over the city keeps clear of them
// before the map is there, and where the file of a tile is lost for good they still stop somebody.
import { WORLD } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import { wallsOf } from '../../move/solids';
import type { Standing } from '../houses/solid';
import { HIGH } from '../houses/far';
import { unwound } from '../wire';

/** Metres along one side of a cell in which houses are looked up. */
const CELL = 32;
const [WEST, NORTH] = [WORLD.minX - 256, WORLD.minZ - 256];
const COLS = Math.ceil((WORLD.maxX + 256 - WEST) / CELL);
const ROWS = Math.ceil((WORLD.maxZ + 256 - NORTH) / CELL);

/** Plain lists, so that a worker can hand them over. */
export type Coarse = {
	/** Corners of every house's outer ring, x and z in whole metres. */
	spots: Int16Array;
	/** Where each house's corners end, its lowest and its highest metre. */
	ends: Uint32Array;
	low: Float32Array;
	top: Float32Array;
	/** The houses of each cell, and where each cell's list ends. */
	houses: Uint32Array;
	cells: Uint32Array;
};

type House = { ring: [number, number][]; low: number; top: number };
/** The houses of the file one after the other, courtyards left out as the map's own walls do. */
function* housesIn(f: Arrays): Generator<House> {
	const [x, z] = [unwound(f.x as Uint8Array, Int32Array), unwound(f.z as Uint8Array, Int32Array)];
	const base = unwound(f.base as Uint8Array, Int32Array);
	for (let i = 0, r = 0, at = 0; i < f.rings!.length; i++) {
		const size = f.corners![r]!;
		const ring = Array.from({ length: size }, (_, k): [number, number] => [x[at + k]!, z[at + k]!]);
		for (let k = 0; k < f.rings![i]!; k++) at += f.corners![r++]!;
		const low = base[i]! * HIGH;
		yield { ring, low, top: low + (f.high![i]! + f.rise![i]!) * HIGH };
	}
}

export function coarseOf(file: Arrays): Coarse {
	const spots: number[] = [];
	const [ends, low, top]: number[][] = [[], [], []];
	const cells: number[][] = Array.from({ length: COLS * ROWS }, () => []);
	for (const { ring, ...h } of housesIn(file)) {
		const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)];
		const cell = (v: number, from: number) => Math.floor((v - from) / CELL);
		for (let j = cell(Math.min(...zs), NORTH); j <= cell(Math.max(...zs), NORTH); j++)
			for (let i = cell(Math.min(...xs), WEST); i <= cell(Math.max(...xs), WEST); i++)
				cells[j * COLS + i]?.push(ends!.length);
		for (const [x, z] of ring) spots.push(x, z);
		ends!.push(spots.length / 2);
		low!.push(h.low);
		top!.push(h.top);
	}
	let sum = 0;
	return {
		spots: new Int16Array(spots),
		ends: new Uint32Array(ends!),
		low: new Float32Array(low!),
		top: new Float32Array(top!),
		houses: new Uint32Array(cells.flat()),
		cells: new Uint32Array(cells.map((list) => (sum += list.length)))
	};
}

/** One tile of the file as walls to walk against (houses/solid.ts). */
export function coarseStanding(file: Arrays, tile: number): Standing {
	const many = file.many as Uint16Array;
	const from = many.subarray(0, tile).reduce((a, b) => a + b, 0);
	const [rows, sizes, edges]: number[][] = [[], [], []];
	let i = 0;
	for (const { ring, low, top } of housesIn(file)) {
		if (i++ < from) continue;
		if (i > from + many[tile]!) break;
		const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)];
		rows!.push(low - 3, top, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
		const walls = wallsOf(ring);
		sizes!.push(walls.length / 4);
		edges!.push(...walls);
	}
	return {
		rows: new Float32Array(rows!),
		many: new Uint16Array(sizes!),
		edges: new Float32Array(edges!),
		until: []
	};
}

/** Answers what the map's walls answer (city/outlines.ts) to whoever hovers or looks for a place. */
export class CoarseWalls {
	readonly list: readonly never[] = [];
	constructor(private readonly own: Coarse) {}

	get bytes(): number {
		return Object.values(this.own).reduce((sum, list) => sum + list.byteLength, 0);
	}

	/** The highest roof over a place, or none in the open. */
	roof(x: number, z: number): number | null {
		const { cells, houses, top } = this.own;
		const [i, j] = [Math.floor((x - WEST) / CELL), Math.floor((z - NORTH) / CELL)];
		if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return null;
		const cell = j * COLS + i;
		let most: number | null = null;
		for (let k = cell ? cells[cell - 1]! : 0; k < cells[cell]!; k++) {
			const h = houses[k]!;
			if ((most === null || top[h]! > most) && this.holds(h, x, z)) most = top[h]!;
		}
		return most;
	}

	/** Whether a house stands where somebody would be. */
	blocks(x: number, z: number, reach = 0.35): boolean {
		return (
			this.roof(x, z) !== null ||
			this.roof(x + reach, z) !== null ||
			this.roof(x - reach, z) !== null ||
			this.roof(x, z + reach) !== null ||
			this.roof(x, z - reach) !== null
		);
	}

	private holds(h: number, x: number, z: number): boolean {
		const { spots, ends } = this.own;
		const [from, end] = [h ? ends[h - 1]! : 0, ends[h]!];
		let hit = false;
		for (let i = from, j = end - 1; i < end; j = i++) {
			const [ax, az, bx, bz] = [spots[i * 2]!, spots[i * 2 + 1]!, spots[j * 2]!, spots[j * 2 + 1]!];
			if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
		}
		return hit;
	}
}
