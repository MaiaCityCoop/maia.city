// Which places of which paths lie around a point, for whoever asks as long as the page is open. Near
// keeps an object for every place, which is right while a plan is made; held all day long the lanes
// of the city were half a million of them. A path knows its own places, so only their numbers stay.
import type { Sample } from './near';
import type { Spot } from './paths';

/** The rows and columns of squares on either side of the middle of the city. */
const HALF = 4096;
/** One number holds the square of a place and its turn: that much room has the turn. */
const TURNS = 2 ** 26;

/** Puts place number `k` of a path into `out`, and says how many metres along it that is. */
export type Read = (path: number, k: number, out: Spot) => number;

type Short = Uint16Array | Int32Array;
/** Room for so many numbers, in half of it where none of them is large. */
const short = (many: number, most: number): Short =>
	most < 65536 ? new Uint16Array(many) : new Int32Array(many);

export class Lying {
	/** The squares where any place is, in order, and which is the first place of each. */
	private readonly squares: Int32Array;
	private readonly from: Uint32Array;
	/** The path and the number of every place, square by square. */
	private readonly paths: Short;
	private readonly places: Short;
	private readonly spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

	/** `counts` says of every path how many places it has; `cell` is the furthest anybody will ask. */
	constructor(
		private readonly read: Read,
		counts: readonly (readonly [path: number, places: number])[],
		private readonly cell = 6
	) {
		const all = counts.reduce((n, [, places]) => n + places, 0);
		const most = (of: 0 | 1) => counts.reduce((m, count) => Math.max(m, count[of]), 0);
		const [paths, places] = [short(all, most(0)), short(all, most(1))];
		const order = new Float64Array(all);
		let n = 0;
		for (const [path, many] of counts)
			for (let k = 0; k < many; k++) {
				read(path, k, this.spot);
				const { x, z } = this.spot;
				order[n] = this.square(Math.floor(x / cell), Math.floor(z / cell)) * TURNS + n;
				[paths[n], places[n]] = [path, k];
				n++;
			}
		order.sort();
		[this.paths, this.places] = [short(all, most(0)), short(all, most(1))];
		const [squares, from]: [number[], number[]] = [[], []];
		order.forEach((v, i) => {
			[this.paths[i], this.places[i]] = [paths[v % TURNS]!, places[v % TURNS]!];
			const square = Math.floor(v / TURNS);
			if (square === squares.at(-1)) return;
			squares.push(square);
			from.push(i);
		});
		from.push(all);
		[this.squares, this.from] = [Int32Array.from(squares), Uint32Array.from(from)];
	}

	/** What it takes in memory. */
	get bytes(): number {
		const { squares, from, paths, places } = this;
		return [squares, from, paths, places].reduce((sum, { byteLength }) => sum + byteLength, 0);
	}

	private square(i: number, j: number): number {
		return (i + HALF) * HALF * 2 + j + HALF;
	}

	/** The first square that has at least this number. */
	private first(square: number): number {
		const { squares } = this;
		let [low, high] = [0, squares.length];
		while (low < high) {
			const middle = (low + high) >> 1;
			if (squares[middle]! < square) low = middle + 1;
			else high = middle;
		}
		return low;
	}

	/** Every place closer than `r`, which may be at most the size of a square. */
	*around(x: number, z: number, r: number): Generator<Sample> {
		const { cell, spot, squares, from, paths, places } = this;
		const [i, j] = [Math.floor(x / cell), Math.floor(z / cell)];
		for (let a = i - 1; a <= i + 1; a++) {
			const last = this.square(a, j + 1);
			const first = this.first(this.square(a, j - 1));
			let end = first;
			while (squares[end]! <= last) end++;
			for (let n = from[first]!; n < from[end]!; n++) {
				const s = this.read(paths[n]!, places[n]!, spot);
				if ((spot.x - x) ** 2 + (spot.z - z) ** 2 >= r * r) continue;
				yield { path: paths[n]!, s, x: spot.x, z: spot.z, dx: spot.dx, dz: spot.dz };
			}
		}
	}
}
