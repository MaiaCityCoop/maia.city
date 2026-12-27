// A flat grid over the map that says which things lie near a place. It is built once; asking it
// makes no garbage, so it can be asked many times in every frame.
import { WORLD } from '../../city/geo';

const CELL = 16;
/** Cells the raster may reach beyond the frame of the map: the lake and the Seehaus lie there. */
const BEYOND = 25;
const clamp = (v: number, most: number) => (v < 0 ? 0 : Math.min(v, most));

export class Grid {
	/** How many things the last question found, and which. */
	count = 0;
	readonly found = new Int32Array(4096);
	private readonly from: Int32Array;
	private readonly items: Int32Array;
	private readonly seen: Int32Array;
	private asked = 0;
	/** Its corner and its size in cells: no wider than what lies in it, with an empty rim for whoever
	 * asks from outside. */
	private readonly west: number;
	private readonly north: number;
	private readonly cols: number;
	private readonly rows: number;

	/** `boxes` holds four numbers for each thing: least x and z, greatest x and z. */
	constructor(boxes: Float32Array) {
		const n = boxes.length / 4;
		this.seen = new Int32Array(n);
		const [x, cols] = span(boxes, 0, WORLD.minX, WORLD.maxX);
		const [z, rows] = span(boxes, 1, WORLD.minZ, WORLD.maxZ);
		[this.west, this.north, this.cols, this.rows] = [x, z, cols, rows];
		this.from = new Int32Array(cols * rows + 1);
		const each = (i: number, visit: (cell: number) => void) => {
			const [c0, c1] = [this.col(boxes[i * 4]!), this.col(boxes[i * 4 + 2]!)];
			const [r0, r1] = [this.row(boxes[i * 4 + 1]!), this.row(boxes[i * 4 + 3]!)];
			for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) visit(r * cols + c);
		};
		for (let i = 0; i < n; i++) each(i, (cell) => this.from[cell + 1]!++);
		for (let i = 0; i < cols * rows; i++) this.from[i + 1]! += this.from[i]!;
		const next = this.from.slice();
		this.items = new Int32Array(this.from[cols * rows]!);
		for (let i = 0; i < n; i++) each(i, (cell) => (this.items[next[cell]!++] = i));
	}

	private col(x: number): number {
		return clamp(Math.floor((x - this.west) / CELL) + 1, this.cols - 1);
	}
	private row(z: number): number {
		return clamp(Math.floor((z - this.north) / CELL) + 1, this.rows - 1);
	}

	/** Finds everything whose cells touch a square around a place, each thing once. */
	near(x: number, z: number, r: number): number {
		this.count = 0;
		const [c0, c1] = [this.col(x - r), this.col(x + r)];
		if (c1 === 0 || c0 === this.cols - 1) return 0;
		const [r0, r1] = [this.row(z - r), this.row(z + r)];
		if (r1 === 0 || r0 === this.rows - 1) return 0;
		this.asked++;
		for (let j = r0; j <= r1; j++)
			for (let i = c0; i <= c1; i++) {
				const cell = j * this.cols + i;
				for (let k = this.from[cell]!; k < this.from[cell + 1]!; k++) {
					const item = this.items[k]!;
					if (this.seen[item] === this.asked) continue;
					this.seen[item] = this.asked;
					if (this.count < this.found.length) this.found[this.count++] = item;
				}
			}
		return this.count;
	}
}

/** From where, and over how many cells, some boxes lie along one axis (0 x, 1 z); on the lines of
 * one raster for the whole world, and never far beyond it. */
function span(boxes: Float32Array, axis: 0 | 1, from: number, to: number): [number, number] {
	let [least, most] = [Infinity, -Infinity];
	for (let i = axis; i < boxes.length; i += 4) {
		if (boxes[i]! < least) least = boxes[i]!;
		if (boxes[i + 2]! > most) most = boxes[i + 2]!;
	}
	const end = Math.ceil((to - from) / CELL) - 1 + BEYOND;
	const cell = (v: number) => clamp(Math.floor((v - from) / CELL) + BEYOND, end + BEYOND) - BEYOND;
	const [first, last] = [cell(least), cell(most)];
	return least > most ? [from, 2] : [from + first * CELL, last - first + 3];
}
