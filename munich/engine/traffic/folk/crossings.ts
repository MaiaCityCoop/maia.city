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
class Squares {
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

	/** The round a place belongs to, and its metres from the beginning of it. */
	on(i: number): { loop: number; at: number } {
		const loop = this.loop[i]!;
		const { start, step } = this.ways.loops[loop]!;
		return { loop, at: (i - start) * step };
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
			const { loop, at } = squares.on(i);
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

/** Every crossing of the ways of people with lanes, links, tracks and the ways of buses. */
export const crossingsOf = (plan: Plan, ways: Ways): Crossings => made(crossing(plan, ways));

/** The same step by step, path by path. */
export function* crossing(plan: Plan, ways: Ways): Generator<void, Crossings> {
	const squares = yield* Squares.of(ways);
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
			for (const c of along(plan, path, reach(path), squares)) all.push(c);
		from[path + 1] = all.length;
		if (path >= rails || path % 8 === 7) yield;
	}
	return {
		from,
		// Places lie a step apart, so what they share reaches a little further.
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
		plan.stop[lane] = line;
	}
}
