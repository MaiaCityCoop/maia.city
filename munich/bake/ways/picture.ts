// The city as a picture of half-metre squares: which are wall, and which open places hang together.
// The bake looks for the yards in it, and the gate asks it afterwards whether all can be reached.
import type { Box, Pt } from '../../city/geo';

export const CELL = 0.5;
/** A square in a wall; one so near a wall that nobody stands on it; the city's streets. */
export const [SOLID, RIM, STREET] = [65535, 65534, 1];
/** An open place smaller than this is counted, but gets no number of its own. */
const LEAST = 2;
const TINY = 65533;

export type Place = {
	id: number;
	/** Square metres a person can stand on. */
	area: number;
	/** Square metres from wall to wall: what a map or an aerial photograph shows of it. */
	whole: number;
	/** One of its squares. */
	at: Pt;
};

export class Picture {
	readonly cols: number;
	readonly rows: number;
	readonly cells: Uint16Array;
	readonly places: Place[] = [];

	constructor(readonly box: Box) {
		this.cols = Math.ceil((box.maxX - box.minX) / CELL);
		this.rows = Math.ceil((box.maxZ - box.minZ) / CELL);
		this.cells = new Uint16Array(this.cols * this.rows);
	}

	/** Fills one house: every square whose middle lies in an odd number of its rings. */
	house(rings: readonly (readonly Pt[])[]): void {
		const { box, cols, rows, cells } = this;
		let [low, high] = [Infinity, -Infinity];
		for (const ring of rings)
			for (const [, z] of ring) [low, high] = [Math.min(low, z), Math.max(high, z)];
		const last = Math.min(rows - 1, Math.floor((high - box.minZ) / CELL));
		for (let j = Math.max(0, Math.floor((low - box.minZ) / CELL)); j <= last; j++) {
			const z = box.minZ + (j + 0.5) * CELL;
			const cuts: number[] = [];
			for (const ring of rings)
				for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
					const [[ax, az], [bx, bz]] = [ring[i]!, ring[k]!];
					if (az > z !== bz > z) cuts.push(ax + ((z - az) / (bz - az)) * (bx - ax));
				}
			cuts.sort((a, b) => a - b);
			for (let c = 0; c + 1 < cuts.length; c += 2) {
				const from = Math.max(0, Math.round((cuts[c]! - box.minX) / CELL));
				const to = Math.min(cols, Math.round((cuts[c + 1]! - box.minX) / CELL));
				if (to > from) cells.fill(SOLID, j * cols + from, j * cols + to);
			}
		}
	}

	/** Keeps everybody `grow` squares off the walls, then numbers what hangs together. */
	flood(grow = 1): void {
		for (let g = 0; g < grow; g++) this.rim(g ? RIM - 10 - g : SOLID, RIM - 11 - g);
		const { cells, cols, places, box } = this;
		for (let p = 0; p < cells.length; p++)
			if (cells[p]! > RIM - 40 && cells[p]! < RIM) cells[p] = RIM;
		const found: { n: number; p: number }[] = [];
		const queue = new Int32Array(1 << 23);
		for (let p = 0; p < cells.length; p++)
			if (!cells[p]) found.push({ n: this.fill(p, TINY, queue), p });
		found.sort((a, b) => b.n - a.n || a.p - b.p);
		found.forEach(({ n, p }, i) => {
			const area = n * CELL * CELL;
			if (area < LEAST) return;
			const id = STREET + i;
			if (id > 60000) throw new Error('more open places than numbers');
			this.fill(p, id, queue);
			const at: Pt = [
				box.minX + ((p % cols) + 0.5) * CELL,
				box.minZ + (Math.floor(p / cols) + 0.5) * CELL
			];
			places.push({ id, area, whole: area, at });
		});
		this.measure();
	}

	/** Adds to every place the squares between it and its walls. */
	private measure(): void {
		const { cells, cols, places } = this;
		for (let p = cols; p < cells.length - cols; p++) {
			if (cells[p] !== RIM) continue;
			const id = [p - 1, p + 1, p - cols, p + cols]
				.map((q) => cells[q]!)
				.find((c) => c < TINY && c);
			const place = id && places[id - STREET];
			if (place) place.whole += CELL * CELL;
		}
	}

	/** Marks the open squares that touch `from`. */
	private rim(from: number, value: number): void {
		const { cells, cols, rows } = this;
		for (let j = 1; j < rows - 1; j++)
			for (let p = j * cols + 1; p < (j + 1) * cols - 1; p++) {
				if (cells[p]) continue;
				const touches =
					cells[p - 1] === from ||
					cells[p + 1] === from ||
					cells[p - cols] === from ||
					cells[p + cols] === from;
				if (touches) cells[p] = value;
			}
	}

	/** Gives all squares that hang together with this one a new value; says how many they are. */
	private fill(start: number, value: number, queue: Int32Array): number {
		const { cells, cols } = this;
		const [old, mask] = [cells[start]!, queue.length - 1];
		let [head, tail] = [0, 1];
		queue[0] = start;
		cells[start] = value;
		const steps = [1, -1, cols, -cols];
		while (head < tail) {
			const p = queue[head++ & mask]!;
			for (const d of steps) {
				const q = p + d;
				if (q < 0 || q >= cells.length || cells[q] !== old) continue;
				cells[q] = value;
				queue[tail++ & mask] = q;
			}
			if (tail - head > mask) throw new Error('the flood is wider than its queue');
		}
		return tail;
	}

	at(x: number, z: number): number {
		const [i, j] = [Math.floor((x - this.box.minX) / CELL), Math.floor((z - this.box.minZ) / CELL)];
		return i < 0 || j < 0 || i >= this.cols || j >= this.rows ? 0 : this.cells[j * this.cols + i]!;
	}

	/** The middles of all squares of one open place. */
	insideOf(id: number, start: Pt): Pt[] {
		const { cells, cols, box } = this;
		const first =
			Math.floor((start[1] - box.minZ) / CELL) * cols + Math.floor((start[0] - box.minX) / CELL);
		const seen = new Set([first]);
		for (const p of seen)
			for (const q of [p + 1, p - 1, p + cols, p - cols]) if (cells[q] === id) seen.add(q);
		return [...seen].map(
			(p): Pt => [
				box.minX + ((p % cols) + 0.5) * CELL,
				box.minZ + (Math.floor(p / cols) + 0.5) * CELL
			]
		);
	}

	/** Metres to the nearest wall in sixteen directions, or 0 when that is less than `least`. */
	roomAt(x: number, z: number, least = 0): number {
		let room = 60;
		for (let k = 0; k < 16; k++) {
			const [dx, dz] = [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)];
			for (let r = CELL; r < room; r += CELL)
				if (this.at(x + dx * r, z + dz * r) === SOLID) room = r;
			if (room <= least) return 0;
		}
		return room;
	}
}
