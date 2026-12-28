// The shape of the land on the walk. The map's heights are thirty metres apart: they turn the high
// bank of the Isar into one long ramp. Here it is a bank again, flat by the water, steep and wooded
// where the springs come out, level behind the crest, and every path is cut into it as a shelf.
//
// Whoever stands in the city asks this height, so trees, lamps and people stand on the same land.
import type { HeightAt } from '../../../city/height';
import { type Grid, soft, STEP } from './grid';
import { ANGEL, atWalk, BEHIND, between, GARDEN, LEVELS, PONDS, SLOPE, toTrodden } from './plan';
import type { Way } from './ways';

const held = (v: number) => Math.min(Math.max(v, 0), 1);
export const ease = (from: number, to: number, v: number): number => {
	const t = held((v - from) / (to - from));
	return t * t * (3 - 2 * t);
};

/** Metres around a path in which the slope is cut away or heaped up for it. */
const SHELF = 2.4;
/** Distances to the edge of a path are kept up to this many metres. */
export const ASIDE = 6;
/** Metres along a square in which pieces of paths are kept. */
const CELL = 16;

/** Lumps in the ground, -1..1, `size` metres apart. */
export function lumps(x: number, z: number, size: number, salt = 0): number {
	const [u, v] = [x / size, z / size];
	const [i, j] = [Math.floor(u), Math.floor(v)];
	const dice = (a: number, b: number) => {
		const s = Math.sin(a * 127.1 + b * 311.7 + salt * 74.7) * 43758.5453;
		return (s - Math.floor(s)) * 2 - 1;
	};
	const [a, b] = [u - i, v - j];
	const [f, g] = [a * a * (3 - 2 * a), b * b * (3 - 2 * b)];
	const north = dice(i, j) * (1 - f) + dice(i + 1, j) * f;
	return north * (1 - g) + (dice(i, j + 1) * (1 - f) + dice(i + 1, j + 1) * f) * g;
}

/** The height a row of the walk shall have from the water to the streets, before anything else is
 * asked; NaN where the map's own height is right. */
function profile(base: HeightAt, z: number): (x: number) => number {
	const [, water, first, last] = between(SLOPE, z) as [number, number, number, number];
	const bank = water + 8;
	const low = base(bank, z);
	// The heights the rows were read from are blurred: the real bank rises on three fifths of that.
	const [foot, crest] = [first + (last - first) / 5, last - (last - first) / 5];
	const flat = low + 0.7 + 0.007 * (foot - bank);
	const street = base(crest + BEHIND, z);
	const top = Math.max(street - 0.8, flat);
	return (x) => {
		if (x <= bank || x >= crest + BEHIND) return Number.NaN;
		if (x < foot) return low + (flat - low) * ((x - bank) / Math.max(foot - bank, 1)) ** 1.1;
		if (x > crest) return top + (street - top) * ((x - crest) / BEHIND);
		const t = (x - foot) / (crest - foot);
		return flat + (top - flat) * (0.72 * t * t * (3 - 2 * t) + 0.28 * t);
	};
}

/** Terraces: what is left of the slope where somebody has built one, `hard` metres from a street. */
function levelled(x: number, z: number, bent: number, base: HeightAt, hard: number): number {
	let out = bent;
	for (const { at, half, turn, high, soft: run } of LEVELS) {
		const [dx, dz] = [x - at[0], z - at[1]];
		if (Math.abs(dx) + Math.abs(dz) > 180) continue;
		const u = Math.abs(dx * Math.cos(turn) + dz * Math.sin(turn)) - half[0];
		const v = Math.abs(dz * Math.cos(turn) - dx * Math.sin(turn)) - half[1];
		const off = Math.hypot(Math.max(u, 0), Math.max(v, 0));
		if (off < run) out += (high - base(x, z) - out) * ease(run, 0, off) * ease(1.9, 7, hard);
	}
	return out;
}

/** A place between the points of the grid, as the two triangles of a square lie. */
export function onGrid(at: (c: number, r: number) => number, x: number, z: number): number {
	const [u, v] = [x / STEP, z / STEP];
	const [c, r] = [Math.floor(u), Math.floor(v)];
	const [f, g] = [u - c, v - r];
	const [p, q] = [at(c + 1, r), at(c, r + 1)];
	if (f + g <= 1) {
		const o = at(c, r);
		return o + (p - o) * f + (q - o) * g;
	}
	const e = at(c + 1, r + 1);
	return e + (q - e) * (1 - f) + (p - e) * (1 - g);
}

export class Land {
	/** Metres the land here lies over the map's height, for every point of the grid. */
	readonly lift: Float32Array;
	/** Metres to the edge of the nearest path, negative on it. */
	readonly aside: Float32Array;
	/** Metres from the middle of that path, less than 0 on its other side: a path narrower than the
	 * squares of the grid is only whole if both of its sides are known. */
	readonly side: Float32Array;
	readonly tar: Uint8Array;
	private readonly near = new Map<number, number[]>();

	private constructor(
		private readonly base: HeightAt,
		readonly grid: Grid,
		readonly ways: readonly Way[]
	) {
		this.lift = new Float32Array(grid.size);
		this.aside = new Float32Array(grid.size).fill(ASIDE);
		this.side = new Float32Array(grid.size).fill(ASIDE);
		this.tar = new Uint8Array(grid.size);
	}

	/** Shapes the land, in pieces of some milliseconds. */
	static *of(base: HeightAt, grid: Grid, ways: readonly Way[]): Generator<void, Land> {
		const land = new Land(base, grid, ways);
		for (let row = 0; row < grid.rows; row += 16) {
			land.raise(row, Math.min(row + 16, grid.rows));
			yield;
		}
		yield* land.cut();
		return land;
	}

	/** How far the land may be bent here: not beside a street, a house or the water. */
	private free(i: number, x: number, z: number): number {
		const { hard, wet } = this.grid;
		let ends = ease(-1262, -1180, z) * ease(630, 560, z);
		if (ends && z < -120 && z > -300)
			for (const [a, b] of PONDS) ends *= ease(10, 44, Math.hypot(x - a, z - b));
		return ends * ease(3, 21, hard[i]! / 10) * ease(1.5, 11, wet[i]! / 10);
	}

	private raise(from: number, to: number): void {
		const { grid, base, lift } = this;
		let row = Number.NaN;
		let shape: (x: number) => number = () => Number.NaN;
		grid.each(
			(i, c, r) => {
				const [x, z] = [c * STEP, r * STEP];
				if (!soft(grid.lies[i]!)) return;
				const free = this.free(i, x, z);
				if (free > 0 && row !== r) shape = profile(base, z);
				row = free > 0 ? r : row;
				const high = free > 0 ? shape(x) : Number.NaN;
				const bent = Number.isNaN(high) ? 0 : (high - base(x, z)) * free;
				// Old trees, moles and rain: no wood has a floor as even as a map's.
				const rough = ease(1, 7, Math.min(grid.hard[i]!, grid.wet[i]!) / 10);
				lift[i] =
					levelled(x, z, bent, base, grid.hard[i]! / 10) +
					rough * (0.16 * lumps(x, z, 9, 1) + 0.07 * lumps(x, z, 3.7, 2));
			},
			from,
			to
		);
	}

	/** Every path lies level across; the slope above it is cut, the one below it heaped. */
	private *cut(): Generator<void, void> {
		const { grid, aside, side, lift, tar } = this;
		const want = new Float32Array(grid.size);
		const share = new Float32Array(grid.size);
		for (const way of this.ways) {
			yield;
			const reach = way.half + ASIDE;
			for (let k = 1; k < way.line.length; k++) {
				const [a, b] = [way.line[k - 1]!, way.line[k]!];
				const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
				const long = dx * dx + dz * dz || 1;
				this.note(a, b, way.half);
				// Ways are drawn in either direction; the side that counts as left must not follow that.
				const turn = dz * 3 + dx > 0 ? 1 : -1;
				const ends = [this.at(a[0], a[1]), this.at(b[0], b[1])] as const;
				const from = [Math.min(a[0], b[0]) - reach, Math.min(a[1], b[1]) - reach] as const;
				const to = [Math.max(a[0], b[0]) + reach, Math.max(a[1], b[1]) + reach] as const;
				for (let r = Math.ceil(from[1] / STEP); r * STEP <= to[1]; r++)
					for (let c = Math.ceil(from[0] / STEP); c * STEP <= to[0]; c++) {
						const i = grid.index(c, r);
						if (i < 0) continue;
						const [x, z] = [c * STEP, r * STEP];
						const t = held(((x - a[0]) * dx + (z - a[1]) * dz) / long);
						const far = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
						const off = far - way.half;
						if (off >= aside[i]!) continue;
						aside[i] = off;
						side[i] = (x - a[0]) * dz - (z - a[1]) * dx > 0 ? far * turn : -far * turn;
						tar[i] = way.tar ? 1 : 0;
						share[i] = ease(SHELF, 0.2, off);
						want[i] = ends[0] + (ends[1] - ends[0]) * t - this.base(x, z);
					}
			}
		}
		this.tread();
		for (let i = 0; i < share.length; i++)
			if (share[i] && soft(grid.lies[i]!)) {
				const calm = share[i]! * ease(0.5, 6, Math.min(grid.hard[i]!, grid.wet[i]!) / 10);
				lift[i] = lift[i]! + (want[i]! - lift[i]!) * calm;
			}
	}

	/** Where so many feet have been that no grass is left. */
	private tread(): void {
		for (const [x, z] of [GARDEN[2]!, ANGEL.at])
			for (let r = Math.round(z / STEP) - 32; r < Math.round(z / STEP) + 32; r++)
				for (let c = Math.round(x / STEP) - 32; c < Math.round(x / STEP) + 32; c++) {
					const off = toTrodden(c * STEP, r * STEP);
					const i = this.grid.index(c, r);
					if (i >= 0 && off < this.aside[i]!) this.aside[i] = this.side[i] = Math.max(off, -2);
				}
	}

	/** Reads one of the lists between its points as the two triangles of a square lie. */
	read(list: ArrayLike<number>, x: number, z: number, none = 0): number {
		return onGrid(
			(c, r) => {
				const i = this.grid.index(c, r);
				return i < 0 ? none : list[i]!;
			},
			x,
			z
		);
	}

	/** The height of the land, on the walk and beside it. */
	readonly at: HeightAt = (x, z) => this.base(x, z) + this.read(this.lift, x, z);

	/** Remembers a piece of a path in every square of the map it comes near. */
	private note(a: readonly number[], b: readonly number[], half: number): void {
		const reach = half + ASIDE;
		const cell = (v: number) => Math.floor(v / CELL);
		for (
			let j = cell(Math.min(a[1]!, b[1]!) - reach);
			j <= cell(Math.max(a[1]!, b[1]!) + reach);
			j++
		)
			for (
				let i = cell(Math.min(a[0]!, b[0]!) - reach);
				i <= cell(Math.max(a[0]!, b[0]!) + reach);
				i++
			) {
				const list = this.near.get(i * 4096 + j);
				if (list) list.push(a[0]!, a[1]!, b[0]!, b[1]!, half);
				else this.near.set(i * 4096 + j, [a[0]!, a[1]!, b[0]!, b[1]!, half]);
			}
	}

	/** Metres to the edge of the nearest path, negative on it; exact, whatever the grid knows. */
	toPath(x: number, z: number): number {
		if (!atWalk(x, z)) return ASIDE;
		const list = this.near.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
		let best = Math.min(Math.max(toTrodden(x, z), -2), ASIDE);
		if (list)
			for (let k = 0; k < list.length; k += 5) {
				const [ax, az] = [list[k]!, list[k + 1]!];
				const [dx, dz] = [list[k + 2]! - ax, list[k + 3]! - az];
				const t = held(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
				const off = Math.hypot(x - ax - dx * t, z - az - dz * t) - list[k + 4]!;
				if (off < best) best = off;
			}
		return best;
	}
}
