// A plain grid over the city for finding what grows near the viewer without looking at all of it.

/** Things sorted into square cells, so a frame looks only at the cells around the viewer. */
export class Cells {
	readonly from: Uint32Array;
	readonly order: Uint32Array;
	private minX = Infinity;
	private minZ = Infinity;
	private cols: number;
	private rows: number;
	constructor(
		things: { x: number; z: number }[],
		private readonly side: number
	) {
		let [maxX, maxZ] = [-Infinity, -Infinity];
		for (const t of things) {
			this.minX = Math.min(this.minX, t.x);
			this.minZ = Math.min(this.minZ, t.z);
			maxX = Math.max(maxX, t.x);
			maxZ = Math.max(maxZ, t.z);
		}
		this.cols = Math.floor((maxX - this.minX) / this.side) + 1;
		this.rows = Math.floor((maxZ - this.minZ) / this.side) + 1;
		const cell = things.map((t) => this.cellOf(t.x, t.z));
		this.from = new Uint32Array(this.cols * this.rows + 1);
		for (const c of cell) this.from[c + 1]!++;
		for (let c = 1; c < this.from.length; c++) this.from[c]! += this.from[c - 1]!;
		const next = this.from.slice();
		this.order = new Uint32Array(things.length);
		cell.forEach((c, i) => (this.order[next[c]!++] = i));
	}
	private cellOf = (x: number, z: number) =>
		Math.floor((z - this.minZ) / this.side) * this.cols + Math.floor((x - this.minX) / this.side);

	/** Writes the things of all cells within `reach` into `out`; gives their number. */
	around(x: number, z: number, reach: number, out: Uint32Array): number {
		const left = Math.max(Math.floor((x - reach - this.minX) / this.side), 0);
		const right = Math.min(Math.floor((x + reach - this.minX) / this.side), this.cols - 1);
		const top = Math.max(Math.floor((z - reach - this.minZ) / this.side), 0);
		const bottom = Math.min(Math.floor((z + reach - this.minZ) / this.side), this.rows - 1);
		let n = 0;
		if (left > right) return n;
		for (let j = top; j <= bottom; j++) {
			const end = this.from[j * this.cols + right + 1]!;
			for (let k = this.from[j * this.cols + left]!; k < end && n < out.length; k++)
				out[n++] = this.order[k]!;
		}
		return n;
	}
}
