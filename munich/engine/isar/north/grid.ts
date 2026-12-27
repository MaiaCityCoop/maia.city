// What the map knows about the ground of the walk, on points two metres apart: what lies there, how
// far it is to the next street or house, to the water and to the edge of the next path. The rows
// follow the river, so only the walk is kept and not the city beside it.
import { CORE, inBox, type Pt } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import { kindOf, type Kind } from '../../ground/kinds';
import { within, type Ring } from '../../../city/outlines';
import { atWalk, BLANK, between, HOME } from './plan';
import type { River } from './river';

/** Metres from point to point, points along a tile's side, and tiles kept in each row of tiles. */
export const STEP = 2;
export const TILE = 32;
const WIDE = 12;
const LINE = WIDE * TILE + 1;
/** The first and the last row, in points. */
export const NORTH = Math.round(HOME.at(-1)![0] / STEP);
export const SOUTH = Math.round(HOME[0]![0] / STEP);

/** What lies on a point. Everything up to SAND is this folder's to draw. */
export const LIES = { hard: 0, lawn: 1, wood: 2, gravel: 3, tar: 4, sand: 5, water: 6 } as const;
export const soft = (lies: number): boolean => lies > LIES.hard && lies < LIES.water;
const OF: Partial<Record<Kind, number>> = {
	grass: LIES.lawn,
	wood: LIES.wood,
	gravel: LIES.gravel,
	trail: LIES.tar,
	sand: LIES.sand,
	river: LIES.water,
	foam: LIES.water,
	pond: LIES.water,
	pool: LIES.water,
	rim: LIES.water
};
/** Metres up to which distances are kept. */
export const FAR = 25;

export class Grid {
	/** Column of points at which each row of tiles begins. */
	readonly starts: Int32Array;
	readonly rows = SOUTH - NORTH + 1;
	readonly lies: Uint8Array;
	/** Share of the square around a point that is the walk's own or water, in sixteenths. */
	readonly share: Uint8Array;
	/** Share of that square that is water, in sixteenths. */
	readonly soak: Uint8Array;
	/** Decimetres to the next street, wall or slab, and to the next water. */
	hard: Uint8Array = new Uint8Array(0);
	wet: Uint8Array = new Uint8Array(0);

	private constructor(readonly river?: River) {
		const bands = Math.ceil(this.rows / TILE) + 1;
		this.starts = Int32Array.from({ length: bands }, (_, k) => {
			const [a, b] = [(NORTH + k * TILE) * STEP, (NORTH + (k + 1) * TILE) * STEP];
			const west = Math.min(
				...[a, (a + b) / 2, b].map((z) => between(HOME, z)[1]!),
				...HOME.filter(([z]) => z >= a && z <= b).map(([, w]) => w)
			);
			return Math.floor(west / STEP / TILE) * TILE;
		});
		this.lies = new Uint8Array(this.rows * LINE);
		this.share = new Uint8Array(this.rows * LINE);
		this.soak = new Uint8Array(this.rows * LINE);
	}

	/** Reads the map into the points, in pieces of some milliseconds. */
	static *of(ground: Arrays, houses: readonly Ring[], river?: River): Generator<void, Grid> {
		const grid = new Grid(river);
		yield* grid.draw(ground);
		grid.widen();
		for (const ring of houses) grid.block(ring);
		yield;
		grid.wash();
		yield;
		// Beyond the walk's borders everything belongs to somebody else.
		grid.each((i, c, r) => {
			if (!atWalk(c * STEP, r * STEP, -4)) grid.lies[i] = grid.share[i] = 0;
		});
		yield;
		grid.hard = grid.spread((i) => grid.lies[i] === LIES.hard);
		yield;
		grid.wet = grid.spread((i) => grid.lies[i] === LIES.water);
		yield;
		grid.shore();
		return grid;
	}

	/** Whether a square of the map reaches into the rows. */
	private meets(x: number, z: number, size: number): boolean {
		const band = (v: number) =>
			Math.min(Math.max(Math.floor((v / STEP - NORTH) / TILE), 0), this.starts.length - 1);
		if (z + size < NORTH * STEP || z > SOUTH * STEP) return false;
		for (let k = band(z); k <= band(z + size); k++) {
			const start = this.starts[k]! * STEP;
			if (x + size > start && x < start + LINE * STEP) return true;
		}
		return false;
	}

	/** The list's place of column 0 in a row, though it lies outside. */
	private row(r: number): number {
		const row = r - NORTH;
		return row < 0 || row >= this.rows ? Number.NaN : row * LINE - this.starts[row >> 5]!;
	}

	/** The list's place of a point by its column and row in the city, or -1. */
	index(c: number, r: number): number {
		const row = r - NORTH;
		if (row < 0 || row >= this.rows) return -1;
		const col = c - this.starts[row >> 5]!;
		return col < 0 || col >= LINE ? -1 : row * LINE + col;
	}
	get size(): number {
		return this.rows * LINE;
	}
	/** Goes over every point: its place in the list, its column and its row in the city. */
	each(visit: (i: number, c: number, r: number) => void, from = 0, to = this.rows): void {
		for (let row = from; row < to; row++) {
			const c0 = this.starts[row >> 5]!;
			for (let k = 0; k < LINE; k++) visit(row * LINE + k, c0 + k, row + NORTH);
		}
	}

	private *draw({ pieces, xz, index, kinds }: Arrays): Generator<void, void> {
		const words = 9;
		const of = new Map(Object.entries(OF).map(([name, lies]) => [kindOf(name as Kind), lies]));
		const paving = kindOf('pavement');
		for (let p = 0; p < pieces!.length; p += words) {
			const [zone, x0, z0, size] = [1, 2, 3, 4].map((k) => pieces![p + k]!) as [
				number,
				number,
				number,
				number
			];
			if (x0 + size < 704 || z0 > SOUTH * STEP) continue;
			// The centre exists twice; the one with kerbs is the one people walk on.
			if (zone !== 1 && inBox(x0 + size / 2, z0 + size / 2, CORE)) continue;
			const kind = kinds![p / words]!;
			const blank = kind === paving;
			const lies = blank ? LIES.sand : (of.get(kind) ?? 0);
			if (!lies || !this.meets(x0, z0, size)) continue;
			const [v0, i0, n] = [pieces![p + 5]!, pieces![p + 7]!, pieces![p + 8]!];
			const corner = (i: number): Pt => {
				const v = (v0 + index![i]!) * 2;
				return [x0 + (xz![v]! / 65535) * size, z0 + (xz![v + 1]! / 65535) * size];
			};
			for (let i = i0; i < i0 + n; i += 3)
				this.triangle(corner(i), corner(i + 1), corner(i + 2), lies, blank);
			yield;
		}
	}

	/** Marks what lies at the points in a triangle, asked every half metre: a border that runs
	 * askew keeps its line although the points are two metres apart. */
	private triangle(a: Pt, b: Pt, c: Pt, lies: number, blank: boolean): void {
		const fine = STEP / 4;
		const low = Math.max(Math.min(a[1], b[1], c[1]), NORTH * STEP - 1);
		const top = Math.min(Math.max(a[1], b[1], c[1]), SOUTH * STEP + 1);
		for (let n = Math.ceil(low / fine - 0.5); (n + 0.5) * fine <= top; n++) {
			const z = (n + 0.5) * fine;
			let [x0, x1] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
			for (const [p, q] of [
				[a, b],
				[b, c],
				[c, a]
			] as const) {
				if (p[1] > z === q[1] > z) continue;
				const x = p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]);
				x0 = Math.min(x0, x);
				x1 = Math.max(x1, x);
			}
			const r = Math.round(z / STEP);
			const zero = this.row(r);
			if (Number.isNaN(zero)) continue;
			const near = Math.abs(z - r * STEP) < fine;
			const start = this.starts[(r - NORTH) >> 5]! * STEP - 1;
			const last = Math.min(x1, start + LINE * STEP);
			for (let m = Math.ceil(Math.max(x0, start) / fine - 0.5); (m + 0.5) * fine < last; m++) {
				const x = (m + 0.5) * fine;
				const col = Math.round(x / STEP);
				const i = zero + col;
				if (blank && !blankAt(x, z)) continue;
				if (this.share[i]! < 16) this.share[i]!++;
				if (lies === LIES.water && this.soak[i]! < 16) this.soak[i]!++;
				if (near && Math.abs(x - col * STEP) < fine) this.lies[i] = lies;
			}
		}
	}

	private block(ring: Ring): void {
		const xs = ring.map((p) => p[0]);
		const zs = ring.map((p) => p[1]);
		for (let r = Math.ceil(Math.min(...zs) / STEP); r * STEP <= Math.max(...zs); r++)
			for (let c = Math.ceil(Math.min(...xs) / STEP); c * STEP <= Math.max(...xs); c++) {
				const i = this.index(c, r);
				if (i < 0 || !within(ring, c * STEP, r * STEP)) continue;
				this.lies[i] = LIES.hard;
				this.share[i] = 0;
			}
	}

	/** A strip of green narrower than the squares never fills one: the city leaves it to the walk, and
	 * the walk would not see it. It is drawn a hand too wide instead of as a slit into the dark. */
	private widen(): void {
		const { share } = this;
		const thin: number[] = [];
		this.each((i, c, r) => {
			if (!share[i] || share[i]! > 9) return;
			for (let k = 0; k < 9; k++)
				if ((share[this.index(c - 1 + (k % 3), r - 1 + Math.floor(k / 3))] ?? 0) > 9) return;
			thin.push(i);
		});
		for (const i of thin) share[i] = Math.min(share[i]! * 2 + 4, 16);
	}

	/** Where the river lies with its gravel and its banks the walk has no ground of its own. */
	private wash(): void {
		const { river, lies } = this;
		if (!river) return;
		this.each((i, c, r) => {
			if (soft(lies[i]!) && river.edge(c * STEP, r * STEP) > 0) lies[i] = LIES.water;
		});
	}

	/** The river tells its distance to a hand; the points alone would know it to two metres. */
	private shore(): void {
		const { river, lies, wet } = this;
		if (!river) return;
		this.each((i, c, r) => {
			if (!soft(lies[i]!) || wet[i]! > 120) return;
			wet[i] = Math.min(wet[i]!, Math.max(Math.round(river.edge(c * STEP, r * STEP) * -10), 1));
		});
	}

	/** Decimetres from each point to the nearest one that `is`: one sweep down and one back up. */
	private spread(is: (i: number) => boolean): Uint8Array {
		const most = FAR * 10;
		const out = new Uint8Array(this.size);
		for (let i = 0; i < out.length; i++) out[i] = is(i) ? 0 : most;
		const { rows, starts } = this;
		const sweep = (way: 1 | -1) => {
			for (let n = 0; n < rows; n++) {
				const row = way > 0 ? n : rows - 1 - n;
				const other = row - way;
				const slip = other < 0 || other >= rows ? 0 : starts[row >> 5]! - starts[other >> 5]!;
				for (let m = 0; m < LINE; m++) {
					const k = way > 0 ? m : LINE - 1 - m;
					const i = row * LINE + k;
					let far = out[i]!;
					if (k - way >= 0 && k - way < LINE) far = Math.min(far, out[i - way]! + 20);
					if (other >= 0 && other < rows)
						for (let a = -1; a <= 1; a++) {
							const j = k + slip + a;
							if (j >= 0 && j < LINE) far = Math.min(far, out[other * LINE + j]! + (a ? 28 : 20));
						}
					out[i] = far;
				}
			}
		};
		sweep(1);
		sweep(-1);
		return out;
	}
}

const blankAt = (x: number, z: number): boolean =>
	BLANK.some(({ ring }) => within(ring as Ring, x, z));
