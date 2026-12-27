// How far a point is from the nearest bank. The rings of all water are cut into short strokes and
// sorted into squares, so one question looks at a handful of them and allocates nothing. The lake
// asks some millions of times while it is built, so everything lies in flat lists.
export type Rings = readonly (readonly number[])[];

const CELL = 8;
/** Squares searched around a point: beyond this many metres the answer is only "far". */
const RINGS = 5;
export const FAR = CELL * RINGS;
/** Of a square: nobody asked yet, a bank runs through it, all land, all water. */
const [UNKNOWN, MIXED, DRY, WET] = [0, 1, 2, 3];

/** Lists of strokes, one after the other: list `i` runs from `from[i]` to `from[i + 1]`. */
type Lists = { from: Uint32Array; strokes: Float64Array };

function listed(count: number, strokes: Float64Array, put: (n: number, to: Put) => void): Lists {
	const from = new Uint32Array(count + 1);
	const all = strokes.length / 4;
	for (let n = 0; n < all; n++) put(n, (list) => from[list + 1]!++);
	for (let i = 0; i < count; i++) from[i + 1]! += from[i]!;
	const at = from.slice();
	const out = new Float64Array(from[count]! * 4);
	for (let n = 0; n < all; n++)
		put(n, (list) => out.set(strokes.subarray(n * 4, n * 4 + 4), at[list]!++ * 4));
	return { from, strokes: out };
}
type Put = (list: number) => void;

export class Edge {
	/** The first square, and how many there are across and down. */
	private readonly x0: number;
	private readonly z0: number;
	private readonly across: number;
	private readonly down: number;
	private readonly cells: Lists;
	/** The same strokes by the row of the map they cross, to count crossings on the way east. */
	private readonly rows: Lists;
	private readonly kept: Float32Array;
	private readonly state: Uint8Array;

	constructor(rings: Rings) {
		const strokes = new Float64Array(rings.reduce((sum, ring) => sum + ring.length * 2, 0));
		const low = [Infinity, Infinity];
		const high = [-Infinity, -Infinity];
		let n = 0;
		for (const ring of rings)
			for (let i = 0; i < ring.length; i += 2) {
				const j = (i + 2) % ring.length;
				strokes.set([ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!], n++ * 4);
				for (const k of [0, 1]) {
					low[k] = Math.min(low[k]!, ring[i + k]!);
					high[k] = Math.max(high[k]!, ring[i + k]!);
				}
			}
		// Room around it for every place from which the bank can still be found.
		const [x0, z0] = low.map((v) => Math.floor(v / CELL) - RINGS - 2) as [number, number];
		const [x1, z1] = high.map((v) => Math.floor(v / CELL) + RINGS + 3) as [number, number];
		const [across, down] = [x1 - x0, z1 - z0];
		[this.x0, this.z0, this.across, this.down] = [x0, z0, across, down];
		this.cells = listed(across * down, strokes, (k, put) => {
			const [ax, az, bx, bz] = strokes.subarray(k * 4, k * 4 + 4) as unknown as number[];
			const [i, j] = [Math.floor((ax! + bx!) / 2 / CELL), Math.floor((az! + bz!) / 2 / CELL)];
			put((j - z0) * across + i - x0);
		});
		this.rows = listed(down, strokes, (k, put) => {
			const [a, b] = [strokes[k * 4 + 1]!, strokes[k * 4 + 3]!];
			for (let r = Math.floor(Math.min(a, b) / CELL); r <= Math.max(a, b) / CELL; r++) put(r - z0);
		});
		this.kept = new Float32Array(across * down).fill(-1);
		this.state = new Uint8Array(across * down);
	}

	/** The number of the square at i, j, or -1 where the map ends. */
	private square(i: number, j: number): number {
		const [u, v] = [i - this.x0, j - this.z0];
		return u < 0 || v < 0 || u >= this.across || v >= this.down ? -1 : v * this.across + u;
	}

	inside(x: number, z: number): boolean {
		const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
		const at = this.square(i, j);
		if (at < 0) return false;
		if (this.state[at] === UNKNOWN) {
			const [mx, mz] = [(i + 0.5) * CELL, (j + 0.5) * CELL];
			const clear = this.search(mx, mz) > CELL * 0.75;
			this.state[at] = clear ? (this.odd(mx, mz) ? WET : DRY) : MIXED;
		}
		const state = this.state[at]!;
		return state === MIXED ? this.odd(x, z) : state === WET;
	}

	/** Whether a line to the east crosses the bank an odd number of times. */
	private odd(x: number, z: number): boolean {
		const { from, strokes: s } = this.rows;
		const row = Math.floor(z / CELL) - this.z0;
		if (row < 0 || row >= this.down) return false;
		let odd = false;
		for (let i = from[row]! * 4; i < from[row + 1]! * 4; i += 4) {
			const [az, bz] = [s[i + 1]!, s[i + 3]!];
			if (az > z === bz > z) continue;
			if (x < ((s[i + 2]! - s[i]!) * (z - az)) / (bz - az) + s[i]!) odd = !odd;
		}
		return odd;
	}

	/** Metres to the nearest bank, FAR at most. Far from it a grid of kept answers is enough. */
	near(x: number, z: number): number {
		const [u, v] = [x / CELL, z / CELL];
		const [i, j] = [Math.floor(u), Math.floor(v)];
		const kept = this.keep(i, j);
		if (kept < CELL * 1.8) return this.search(x, z);
		const [f, g] = [u - i, v - j];
		return (
			(kept * (1 - f) + this.keep(i + 1, j) * f) * (1 - g) +
			(this.keep(i, j + 1) * (1 - f) + this.keep(i + 1, j + 1) * f) * g
		);
	}

	private keep(i: number, j: number): number {
		const at = this.square(i, j);
		if (at < 0) return FAR;
		if (this.kept[at]! < 0) this.kept[at] = this.search(i * CELL, j * CELL);
		return this.kept[at]!;
	}

	private search(x: number, z: number): number {
		const [cx, cz] = [Math.floor(x / CELL) - this.x0, Math.floor(z / CELL) - this.z0];
		const { across, down } = this;
		let best = FAR * FAR;
		for (let r = 0; r <= RINGS; r++) {
			// A stroke in this circle of squares cannot be nearer than this.
			const least = Math.max(0, (r - 1) * CELL);
			if (least * least > best) break;
			for (let j = Math.max(-r, -cz); j <= r && cz + j < down; j++)
				for (let i = -r; i <= r; i += Math.abs(j) === r || r === 0 ? 1 : 2 * r)
					if (cx + i >= 0 && cx + i < across)
						best = nearest(this.cells, (cz + j) * across + cx + i, x, z, best);
		}
		return Math.sqrt(best);
	}
}

/** The square of the distance to the nearest stroke of a list, or `best` if none is nearer. */
function nearest({ from, strokes: s }: Lists, list: number, x: number, z: number, best: number) {
	for (let i = from[list]! * 4, end = from[list + 1]! * 4; i < end; i += 4) {
		const [px, pz] = [x - s[i]!, z - s[i + 1]!];
		const [ux, uz] = [s[i + 2]! - s[i]!, s[i + 3]! - s[i + 1]!];
		const along = (px * ux + pz * uz) / (ux * ux + uz * uz || 1);
		const t = Math.min(Math.max(along, 0), 1);
		const [dx, dz] = [px - ux * t, pz - uz * t];
		const off = dx * dx + dz * dz;
		if (off < best) best = off;
	}
	return best;
}
