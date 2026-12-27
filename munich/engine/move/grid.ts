// A flat grid over the map that says which things lie near a place. It is built once; asking it
// makes no garbage, so it can be asked many times in every frame.
import { WORLD } from '../../city/geo';

const CELL = 16;
const COLS = Math.ceil((WORLD.maxX - WORLD.minX) / CELL) + 2;
const ROWS = Math.ceil((WORLD.maxZ - WORLD.minZ) / CELL) + 2;

const clamp = (v: number, most: number) => (v < 0 ? 0 : Math.min(v, most));
const col = (x: number) => clamp(Math.floor((x - WORLD.minX) / CELL) + 1, COLS - 1);
const row = (z: number) => clamp(Math.floor((z - WORLD.minZ) / CELL) + 1, ROWS - 1);

export class Grid {
	/** How many things the last question found, and which. */
	count = 0;
	readonly found = new Int32Array(4096);
	private readonly from = new Int32Array(COLS * ROWS + 1);
	private readonly items: Int32Array;
	private readonly seen: Int32Array;
	private asked = 0;

	/** `boxes` holds four numbers for each thing: least x and z, greatest x and z. */
	constructor(boxes: Float32Array) {
		const n = boxes.length / 4;
		this.seen = new Int32Array(n);
		const each = (i: number, visit: (cell: number) => void) => {
			for (let r = row(boxes[i * 4 + 1]!); r <= row(boxes[i * 4 + 3]!); r++)
				for (let c = col(boxes[i * 4]!); c <= col(boxes[i * 4 + 2]!); c++) visit(r * COLS + c);
		};
		for (let i = 0; i < n; i++) each(i, (cell) => this.from[cell + 1]!++);
		for (let i = 0; i < COLS * ROWS; i++) this.from[i + 1]! += this.from[i]!;
		const next = this.from.slice();
		this.items = new Int32Array(this.from[COLS * ROWS]!);
		for (let i = 0; i < n; i++) each(i, (cell) => (this.items[next[cell]!++] = i));
	}

	/** Finds everything whose cells touch a square around a place, each thing once. */
	near(x: number, z: number, r: number): number {
		const [c0, c1, r0, r1] = [col(x - r), col(x + r), row(z - r), row(z + r)];
		this.asked++;
		this.count = 0;
		for (let j = r0; j <= r1; j++)
			for (let i = c0; i <= c1; i++) {
				const cell = j * COLS + i;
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
