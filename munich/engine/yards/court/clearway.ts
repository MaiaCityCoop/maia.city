// Whether the yard stays one place: a thing that stands in a neck between two walls would shut off
// whatever lies behind it. Asked before anything is put down, on the yard's own half-metre map.
import { CELL, type Region } from './region';
import { type Rect, within } from './site';

/** Half a walker's breadth, and how near to a wall the middle of one comes. */
const [BODY, WALL] = [0.3, 0.5] as const;
/** Squares that may be lost behind a thing: a corner of six square metres nobody misses. */
const CORNER = 24;

export class Clearway {
	/** Squares where nobody can walk. */
	private readonly taken: Uint8Array;
	private known = 0;

	constructor(
		private readonly r: Region,
		private readonly rects: readonly Rect[],
		sheds: readonly Rect[]
	) {
		this.taken = Uint8Array.from(r.far, (far) => (far >= WALL ? 0 : 1));
		for (const shed of sheds) for (const k of this.under(shed)) this.taken[k] = 1;
	}

	/** The squares under a thing on which one could walk until now. */
	private under(t: Rect): number[] {
		const { x0, z0, wide, high } = this.r;
		const reach = Math.hypot(t.hx, t.hz) + BODY;
		const [i0, i1] = [t.x - reach, t.x + reach].map((x) => Math.floor((x - x0) / CELL));
		const [j0, j1] = [t.z - reach, t.z + reach].map((z) => Math.floor((z - z0) / CELL));
		const out: number[] = [];
		for (let j = Math.max(j0!, 0); j <= Math.min(j1!, high - 1); j++)
			for (let i = Math.max(i0!, 0); i <= Math.min(i1!, wide - 1); i++) {
				const k = j * wide + i;
				const free = !this.taken[k];
				if (free && within(t, x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL, BODY)) out.push(k);
			}
		return out;
	}

	/** Whether one still comes everywhere once the thing stands there. */
	keeps(t: Rect): boolean {
		for (; this.known < this.rects.length; this.known++)
			for (const k of this.under(this.rects[this.known]!)) this.taken[k] = 1;
		const { wide } = this.r;
		const cells = this.under(t);
		for (const k of cells) this.taken[k] = 1;
		const sides = [1, -1, wide, -wide];
		const round = new Set(cells.flatMap((k) => sides.map((by) => k + by)));
		for (const k of round) if (this.taken[k]) round.delete(k);
		let places = 0;
		while (round.size && places < 2) places += +(this.spread(round) > CORNER);
		for (const k of cells) this.taken[k] = 0;
		return places < 2;
	}

	/** Walks from one of the squares until all of them are met or nothing is left; how far it came. */
	private spread(round: Set<number>): number {
		const { wide } = this.r;
		const [first] = round;
		const seen = new Set([first!]);
		for (const k of seen) {
			round.delete(k);
			// The rest hangs together with this one: nothing is cut off.
			if (!round.size && seen.size > CORNER) return seen.size;
			for (const next of [k + 1, k - 1, k + wide, k - wide]) if (!this.taken[next]) seen.add(next);
		}
		return seen.size;
	}
}
