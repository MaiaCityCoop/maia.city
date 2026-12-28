// Where the ways of people on foot lead over the ways of vehicles. It is worked out once from both
// maps: metres of the path that somebody on foot uses, and metres of their round that lie on it.
import type { Ways } from '../../people/loops';
import { made } from '../../render/queue';
import { BIKE } from '../network/lanes';
import type { Spot } from '../network/paths';
import type { Plan } from '../network/plan';

/** Metres between the middle of a vehicle and somebody on foot who are in each other's way: half
 * the breadth of the vehicle, somebody who walks beside another, and what sticks out in a bend. */
const REACH = { bike: 1, car: 1.6, bus: 2, tram: 1.85 } as const;
/** The same for a car where nobody walks beside another: along a kerb it only drives past them. */
const ALONE = 1.35;
/** Metres between two looks along a path, and the size of a square of the search. */
const STEP = 1;
const CELL = 2;
/** Metres of a path that belong to one crossing at most: whoever walks along the lane is on many. */
const LONG = 4;

/** All crossings, those of one path in a row and in the order in which a vehicle meets them. */
export type Crossings = {
	/** First crossing of every path, and one more at the end. */
	from: Int32Array;
	/** Metres of the path from where to where. */
	p0: Float32Array;
	p1: Float32Array;
	/** The round of the people, and its metres that lie on the path. */
	loop: Int32Array;
	l0: Float32Array;
	l1: Float32Array;
};

type Found = { p0: number; p1: number; loop: number; l0: number; l1: number };

/** Places on the rounds of people by the square they lie in. */
export class Squares {
	private readonly cells = new Map<number, number[]>();
	private readonly loop: Int32Array;
	readonly found: number[] = [];

	private constructor(readonly ways: Ways) {
		this.loop = new Int32Array(ways.at.length / 4);
	}

	static *of(ways: Ways): Generator<void, Squares> {
		const squares = new Squares(ways);
		const { cells, loop } = squares;
		for (const [l, { start, count }] of ways.loops.entries()) {
			loop.fill(l, start, start + count);
			for (let i = start; i < start + count; i++) {
				const key = squares.key(ways.at[i * 4]!, ways.at[i * 4 + 2]!);
				const cell = cells.get(key);
				if (cell) cell.push(i);
				else cells.set(key, [i]);
			}
			if (l % 16 === 15) yield;
		}
		return squares;
	}

	private key = (x: number, z: number) =>
		(Math.floor(x / CELL) + 8192) * 16384 + Math.floor(z / CELL) + 8192;

	/** Numbers of the places closer than `r`, which is at most the size of a square. */
	around(x: number, z: number, r: number): number[] {
		const { found, cells, ways } = this;
		found.length = 0;
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++) {
				const cell = cells.get(this.key(x + a * CELL, z + b * CELL));
				if (!cell) continue;
				for (const i of cell)
					if ((ways.at[i * 4]! - x) ** 2 + (ways.at[i * 4 + 2]! - z) ** 2 < r * r) found.push(i);
			}
		return found;
	}

	/** The round a place belongs to, its metres from the beginning of it, and from the spot. */
	on(i: number, { x, z }: { x: number; z: number }): { loop: number; at: number; far: number } {
		const loop = this.loop[i]!;
		const { start, step } = this.ways.loops[loop]!;
		const far = Math.hypot(this.ways.at[i * 4]! - x, this.ways.at[i * 4 + 2]! - z);
		return { loop, at: (i - start) * step, far };
	}
}

function along(plan: Plan, path: number, reach: number, squares: Squares): Found[] {
	const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	const long = plan.paths.length[path]!;
	const n = Math.max(Math.ceil(long / STEP), 1);
	const [out, open]: [Found[], Found[]] = [[], []];
	for (let k = 0; k <= n; k++) {
		const s = (k / n) * long;
		plan.paths.at(path, s, spot);
		for (const i of squares.around(spot.x, spot.z, reach)) {
			const { loop, at, far } = squares.on(i, spot);
			if (reach === REACH.car && far > ALONE && !squares.ways.loops[loop]!.pairs) continue;
			const own = open.find(
				(c) =>
					c.loop === loop &&
					at > c.l0 - 2 &&
					at < c.l1 + 2 &&
					s - c.p1 < 2.5 * STEP &&
					s - c.p0 < LONG
			);
			if (own) {
				own.p1 = s;
				own.l0 = Math.min(own.l0, at);
				own.l1 = Math.max(own.l1, at);
			} else {
				const made = { p0: s, p1: s, loop, l0: at, l1: at };
				open.push(made);
				out.push(made);
			}
		}
		for (let j = open.length - 1; j >= 0; j--)
			if (s - open[j]!.p1 > 2.5 * STEP || s - open[j]!.p0 >= LONG) open.splice(j, 1);
	}
	return out.sort((a, b) => a.p0 - b.p0);
}

/** Metres further than its outermost place in reach at which a round leaves the reach of a path. The
 * places lie a stride apart, and whoever waits stands less than that before the rails. */
function beyond(
	plan: Plan,
	ways: Ways,
	path: number,
	c: Found,
	reach: number,
	way: 1 | -1
): number {
	const { start, count, step } = ways.loops[c.loop]!;
	const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	const n = Math.round((way < 0 ? c.l0 : c.l1) / step);
	const place = (k: number) => (start + (((k % count) + count) % count)) * 4;
	const [a, b] = [place(n), place(n + way)];
	for (let f = 0; f < 1; f += 0.125) {
		const x = ways.at[a]! + (ways.at[b]! - ways.at[a]!) * f;
		const z = ways.at[a + 2]! + (ways.at[b + 2]! - ways.at[a + 2]!) * f;
		let near = Infinity;
		for (let s = c.p0 - 2; s <= c.p1 + 2; s += STEP / 4) {
			plan.paths.at(path, Math.min(Math.max(s, 0), plan.paths.length[path]!), spot);
			near = Math.min(near, (spot.x - x) ** 2 + (spot.z - z) ** 2);
		}
		if (near > reach * reach) return f * step;
	}
	return step;
}

/** Every crossing of the ways of people with lanes, links, tracks and the ways of buses. */
export const crossingsOf = (plan: Plan, ways: Ways): Crossings => made(crossing(plan, ways));

/** The same step by step, path by path. */
export function* crossing(plan: Plan, ways: Ways, known?: Squares): Generator<void, Crossings> {
	const squares = known ?? (yield* Squares.of(ways));
	const { net, lanes, rails, busBase, buses } = plan;
	const reach = (path: number) => {
		if (path >= busBase) return REACH.bus;
		if (path >= rails) return REACH.tram;
		const { use } = net.lanes[path] ?? net.links[path - lanes]!;
		return use === BIKE ? REACH.bike : REACH.car;
	};
	const paths = busBase + buses.length;
	const from = new Int32Array(paths + 1);
	const all: Found[] = [];
	for (let path = 0; path < paths; path++) {
		// Nobody walks where the road runs under the ground or behind the edge of the drawn world.
		if (!(path >= lanes && path < rails && net.links[path - lanes]!.hidden))
			for (const c of along(plan, path, reach(path), squares)) {
				const wide = reach(path);
				const own = wide === REACH.car && !ways.loops[c.loop]!.pairs ? ALONE : wide;
				const more = (way: 1 | -1) => beyond(plan, ways, path, c, own, way);
				all.push({ ...c, l0: c.l0 - more(-1), l1: c.l1 + more(1) });
			}
		from[path + 1] = all.length;
		if (path >= rails || path % 8 === 7) yield;
	}
	return {
		from,
		// Looks lie a step apart, so what they share reaches a little further.
		p0: Float32Array.from(all, (c) => c.p0 - STEP / 2),
		p1: Float32Array.from(all, (c) => c.p1 + STEP / 2),
		loop: Int32Array.from(all, (c) => c.loop),
		l0: Float32Array.from(all, (c) => c.l0),
		l1: Float32Array.from(all, (c) => c.l1)
	};
}

/** Metres between the bumper and the way of the people at a stop line, and how far back from the
 * junction a line may move for them. */
const LINE = 1;
const BACK = 9;
/** Metres the longest car takes behind a line, with room to the tracks. */
const LONGEST = 6.5;

/** Metres of a path that a round keeps to it around crossing `k`: a few where people cross, many
 * where they walk along the lane. */
function lasts({ from, p0, p1, loop }: Crossings, path: number, k: number): number {
	let [a, b] = [p0[k]!, p1[k]!];
	for (let more = true; more; ) {
		more = false;
		for (let j = from[path]!; j < from[path + 1]!; j++) {
			if (loop[j] !== loop[k] || p1[j]! < a - 1.5 || p0[j]! > b + 1.5) continue;
			if (p0[j]! >= a && p1[j]! <= b) continue;
			[a, b, more] = [Math.min(a, p0[j]!), Math.max(b, p1[j]!), true];
		}
	}
	return b - a;
}

/** Whoever waits at a line that has moved back must not stand on the tracks behind it: then the line
 * lies before the tracks, as in network/plan.ts. Null where there is no room for that. */
function offRails({ zones: { from, items } }: Plan, lane: number, line: number): number | null {
	let at = line;
	for (let k = from[lane + 1]! - 2; k >= from[lane]!; k -= 2)
		if (items[k + 1]! > at - LONGEST && items[k]! < at + 0.5) at = items[k]! - 0.8;
	return at > 6 ? at : null;
}

/** Puts the stop line of every lane before the crossing at its end: whoever waits at a red light
 * waits where nobody walks. */
export function linesBefore(plan: Plan, on: Crossings): void {
	for (let lane = 0; lane < plan.lanes; lane++) {
		const mapped = plan.stop[lane]!;
		let line = mapped;
		for (let k = on.from[lane + 1]! - 1; k >= on.from[lane]!; k--) {
			const [a, b] = [on.p0[k]!, on.p1[k]!];
			// Somebody who stands at the line has a car's length behind the bumper; two ways of people
			// closer than that are one crossing.
			if (b < line - 5 || a > line + LINE || lasts(on, lane, k) > 8) continue;
			const back = a - LINE;
			if (back < line && back > 6 && mapped - back <= BACK) line = back;
		}
		if (line < mapped) plan.stop[lane] = offRails(plan, lane, line) ?? mapped;
	}
}
