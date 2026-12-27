// The way out of a station for somebody who did not walk in: whoever steps off a train has no steps
// of their own to go back. From the platform the search spreads over floors and stairs, the highest
// floor it knows first, a few places a frame, and is done long before anybody wants to leave.
import type { Crumbs } from './crumbs';
import type { Space, Spot } from './space';
import { GIRTH, TALL } from './walk';

/** Metres between two places; the narrowest moving stair, a metre wide, still holds a way. */
const STRIDE = 0.7;
/** The steepest step from one place to the next. */
const RISES = 0.75;
const MOST = 60_000;
/** Floors lie well over two metres apart. */
const HIGH = 2.4;
const STOREYS = 64;
/** How far to both sides the grid's corners are rounded off, one turn after the other. */
const ROUND = [1, 2, 4, 6, 4, 2] as const;
/** Neighbours on the grid, straight ones first, so the way does not zigzag. */
const AROUND = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, 1, -1, -1, 1, -1, -1] as const;

export class WayOut {
	/** Places reached so far, and from which each was reached. */
	private readonly at = new Float32Array(MOST * 3);
	private readonly from = new Int32Array(MOST);
	private readonly seen = new Set<number>();
	/** For each storey the places still to look at: the first, the last, and who comes after whom. */
	private readonly first = new Int32Array(STOREYS).fill(-1);
	private readonly last = new Int32Array(STOREYS);
	private readonly after = new Int32Array(MOST);
	private count = 0;
	private waiting = 0;
	/** The first place under the open sky, or -1. */
	private end = -1;
	private readonly way: Spot[] = [];
	/** Corners that are still to be rounded off. */
	private rubs = 0;
	/** Where the search began, in cells, which keeps the numbers of the cells small. */
	private x = 0;
	private z = 0;

	/** Nothing is looked for, or everything has been. */
	get idle(): boolean {
		return this.end >= 0 ? !this.rubs : !this.waiting;
	}

	forget(): void {
		this.count = this.waiting = 0;
		this.first.fill(-1);
		this.end = -1;
	}

	begin(x: number, y: number, z: number): void {
		this.forget();
		this.seen.clear();
		this.x = x;
		this.z = z;
		this.reach(0, 0, y, -1);
	}

	private reach(i: number, j: number, y: number, from: number): void {
		const storey = Math.min(Math.max(Math.round(y / HIGH) + STOREYS / 2, 0), STOREYS - 1);
		const key = ((i + 1024) * 2048 + (j + 1024)) * STOREYS + storey;
		if (this.count === MOST || this.seen.has(key)) return;
		this.seen.add(key);
		const k = this.count++;
		this.at.set([i, y, j], k * 3);
		this.from[k] = from;
		this.after[k] = -1;
		if (this.first[storey] === -1) this.first[storey] = k;
		else this.after[this.last[storey]!] = k;
		this.last[storey] = k;
		this.waiting++;
	}

	/** The next place to look at: the longest known one of the highest storey. */
	private take(): number {
		const { first } = this;
		let s = STOREYS - 1;
		while (first[s] === -1) s--;
		const k = first[s]!;
		first[s] = this.after[k]!;
		this.waiting--;
		return k;
	}

	/** Whether one stands in the street here, a step from the last stair. */
	private open(space: Space, x: number, y: number, z: number): boolean {
		const street = space.height(x, z);
		return Math.abs(street - y) < RISES && space.free(x, street, z, GIRTH, TALL);
	}

	/** Looks at `n` more places. */
	look(space: Space, n: number): void {
		const { at } = this;
		for (let done = 0; done < n && !this.idle; done++) {
			if (this.end >= 0) {
				this.rub(space);
				continue;
			}
			const k = this.take();
			const [i, y, j] = [at[k * 3]!, at[k * 3 + 1]!, at[k * 3 + 2]!];
			for (let a = 0; a < 16; a += 2) {
				const [u, v] = [i + AROUND[a]!, j + AROUND[a + 1]!];
				const [x, z] = [this.x + u * STRIDE, this.z + v * STRIDE];
				const floor = space.inside(x, y + RISES - 0.38, z);
				if (floor !== null && Math.abs(floor - y) < RISES) this.reach(u, v, floor, k);
				else if (floor === null && this.open(space, x, y, z)) {
					this.reach(u, v, space.height(x, z), k);
					this.end = this.count - 1;
					this.trace();
					return;
				}
			}
		}
	}

	/** The way from the street inwards, as far as it is known. */
	private trace(): void {
		this.way.length = 0;
		for (let k = this.end; k >= 0; k = this.from[k]!) {
			const [i, y, j] = this.at.subarray(k * 3, k * 3 + 3);
			this.way.push({ x: this.x + i! * STRIDE, y: y!, z: this.z + j! * STRIDE });
		}
		this.rubs = ROUND.length * this.way.length;
	}

	/** Rounds off one of the grid's corners, if a body still fits there. */
	private rub(space: Space): void {
		const { way } = this;
		const k = --this.rubs % way.length;
		// Towards both ends the arc gets shorter, so the ends stay where they are.
		const r = Math.min(ROUND[(this.rubs / way.length) | 0]!, k, way.length - 1 - k);
		if (!r) return;
		const [a, p, b] = [way[k - r]!, way[k]!, way[k + r]!];
		const [x, z] = [(a.x + p.x + b.x) / 3, (a.z + p.z + b.z) / 3];
		const y = space.inside(x, p.y + 0.4, z);
		if (y === null || Math.abs(y - p.y) > RISES || !space.free(x, y, z, GIRTH, TALL)) return;
		[p.x, p.y, p.z] = [x, y, z];
	}

	/** Lays the way that was found, and on along the steps made since the search began. */
	lay(crumbs: Crumbs): void {
		if (this.end < 0) return;
		const since = crumbs.steps();
		crumbs.clear();
		for (const p of this.way) crumbs.drop(p.x, p.y, p.z);
		for (let k = 0; k < since.length; k += 3) crumbs.drop(since[k]!, since[k + 1]!, since[k + 2]!);
	}
}
