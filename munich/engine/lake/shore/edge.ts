// How far a point is from the nearest bank. The rings of all water are cut into short strokes and
// sorted into squares, so one question looks at a handful of them and allocates nothing.
export type Rings = readonly (readonly number[])[];

const CELL = 8;
/** Squares searched around a point: beyond this many metres the answer is only "far". */
const RINGS = 5;
export const FAR = CELL * RINGS;

export class Edge {
	private readonly cells = new Map<number, number[]>();
	private readonly kept = new Map<number, number>();
	/** The same strokes by the row of the map they cross, to count crossings on the way east. */
	private readonly rows = new Map<number, number[]>();

	constructor(rings: Rings) {
		for (const ring of rings)
			for (let i = 0; i < ring.length; i += 2) {
				const j = (i + 2) % ring.length;
				const stroke = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!];
				const x = Math.floor((stroke[0]! + stroke[2]!) / 2 / CELL);
				const z = Math.floor((stroke[1]! + stroke[3]!) / 2 / CELL);
				const key = this.key(x, z);
				const list = this.cells.get(key);
				if (list) list.push(...stroke);
				else this.cells.set(key, stroke);
				const [low, high] = [Math.min(stroke[1]!, stroke[3]!), Math.max(stroke[1]!, stroke[3]!)];
				for (let row = Math.floor(low / CELL); row <= Math.floor(high / CELL); row++) {
					const along = this.rows.get(row);
					if (along) along.push(...stroke);
					else this.rows.set(row, [...stroke]);
				}
			}
	}

	private key(x: number, z: number): number {
		return (x + 4096) * 8192 + z + 4096;
	}

	inside(x: number, z: number): boolean {
		const list = this.rows.get(Math.floor(z / CELL));
		if (!list) return false;
		let odd = false;
		for (let i = 0; i < list.length; i += 4) {
			const [ax, az, bx, bz] = [list[i]!, list[i + 1]!, list[i + 2]!, list[i + 3]!];
			if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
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
		const key = this.key(i, j);
		let far = this.kept.get(key);
		if (far === undefined) this.kept.set(key, (far = this.search(i * CELL, j * CELL)));
		return far;
	}

	private search(x: number, z: number): number {
		const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
		let best = FAR * FAR;
		for (let r = 0; r <= RINGS; r++) {
			// A stroke in this circle of squares cannot be nearer than this.
			const least = Math.max(0, (r - 1) * CELL);
			if (least * least > best) break;
			for (let j = -r; j <= r; j++)
				for (let i = -r; i <= r; i += Math.abs(j) === r || r === 0 ? 1 : 2 * r) {
					const list = this.cells.get(this.key(cx + i, cz + j));
					if (list) best = Math.min(best, nearest(list, x, z));
				}
		}
		return Math.sqrt(best);
	}
}

/** The square of the distance to the nearest of some strokes. */
function nearest(list: readonly number[], x: number, z: number): number {
	let best = Infinity;
	for (let i = 0; i < list.length; i += 4) {
		const [ax, az] = [list[i]!, list[i + 1]!];
		const [ux, uz] = [list[i + 2]! - ax, list[i + 3]! - az];
		const along = ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1);
		const t = Math.min(Math.max(along, 0), 1);
		const [dx, dz] = [x - ax - ux * t, z - az - uz * t];
		best = Math.min(best, dx * dx + dz * dz);
	}
	return best;
}
