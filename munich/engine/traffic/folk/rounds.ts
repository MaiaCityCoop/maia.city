// Everybody on foot who walks a round, for those who drive and for the people themselves: party by
// party, each with its place on the round at second 0, and where one waits before every crossing.
import type { Person } from '../../people/crowd';
import { crowdAt, SCENES } from '../../people/crowd';
import type { Loop, Ways } from '../../people/loops';
import { pause } from '../../render/queue';
import { BIKE } from '../network/lanes';
import type { Plan } from '../network/plan';
import { type Crossings, crossing, Squares } from './crossings';
import { type Strip, strips } from './strips';

/** Metres before and behind somebody that belong to them: a stride, a pram, a dog on its lead. */
export const ROOM = 0.8;
/** Metres between somebody who waits and the first step into the way of a vehicle: a pram is
 * pushed before them. */
const STAND = 0.6;
/** Metres between two ways of vehicles in which there is room to wait; closer ones are crossed in
 * one go, and nobody waits between two tracks. */
const REFUGE = 1.4;
/** Metres before and behind whatever is crossed in which people may stand in line. */
const QUEUE = 15;

const mod = (v: number, n: number) => v - Math.floor(v / n) * n;

export class Rounds {
	readonly long: Float32Array;
	readonly pace: Float32Array;
	/** The first party of each round, and one more at the end. */
	readonly from: Int32Array;
	/** Metres of the foremost of a party at second 0, and from there to the last of it. */
	readonly start: Float32Array;
	readonly tail: Float32Array;
	readonly who: readonly (readonly Person[])[];
	/** Metres of the round where one waits before each crossing, and from there to beyond it. */
	readonly edge: Float32Array;
	readonly over: Float32Array;
	/** For each round what is crossed in one go: where one waits, and metres from there to beyond. */
	readonly beds: number[][];
	/** The lights of each round, and where one waits for them. */
	readonly lights: { from: number; signal: Loop['gates'][0]['signal'] }[][];
	/** Where two rounds lead through one narrow place near a crossing. */
	strips: readonly Strip[][] = [];
	private readonly rank: Float32Array;
	private readonly scene: Uint8Array;
	/** How many of each scene are out in the hour that is driven. */
	private readonly share = new Float32Array(SCENES.length);
	private hour = -1;

	/** Everybody of a town among what drives there, step by step. */
	static *laying(plan: Plan, ways: Ways, people: readonly Person[]): Generator<void, Rounds> {
		const squares = yield* Squares.of(ways);
		const on = yield* crossing(plan, ways, squares);
		const rounds = yield* pause(new Rounds(plan, on, ways.loops, people));
		rounds.strips = yield* strips(ways, squares, (l, at) => rounds.near(l, at));
		return rounds;
	}

	private constructor(
		plan: Plan,
		readonly on: Crossings,
		readonly loops: readonly Loop[],
		people: readonly Person[]
	) {
		this.long = Float32Array.from(loops, (l) => l.count * l.step);
		this.pace = Float32Array.from(loops, (l) => l.pace);
		const by = new Map(loops.map((l) => [l, [] as Person[][]]));
		for (const party of partiesOf(people)) by.get(party[0]!.loop!)?.push(party);
		const first = (party: readonly Person[]) => Math.max(...party.map((p) => p.start));
		const lists = loops.map((l, i) =>
			by
				.get(l)!
				.map((party) => ({ party, at: mod(first(party), this.long[i]!) }))
				.sort((a, b) => a.at - b.at)
		);
		this.from = new Int32Array(lists.length + 1);
		lists.forEach((l, i) => (this.from[i + 1] = this.from[i]! + l.length));
		const all = lists.flat();
		this.who = all.map(({ party }) => party);
		this.start = Float32Array.from(all, ({ at }) => at);
		this.tail = Float32Array.from(this.who, (w) => first(w) - Math.min(...w.map((p) => p.start)));
		this.rank = Float32Array.from(this.who, (w) => w[0]!.rank);
		this.scene = Uint8Array.from(this.who, (w) => SCENES.indexOf(w[0]!.place));
		this.edge = this.on.l0.map((at) => at - STAND);
		const bike = bikesOf(plan);
		this.beds = loops.map(() => []);
		// Bicycles are let through between two others, but what lies in the middle of a street or of
		// the rails is waited for before them, a light too, or whoever waits would stand on them.
		this.bedded((path) => !bike(path));
		this.bedded(bike);
		this.lights = loops.map(({ gates }, l) =>
			gates.map(({ from, signal }) => ({ from: this.before(l, from), signal }))
		);
		this.over = this.on.l1.map((l1, k) => {
			const loop = this.on.loop[k]!;
			return mod(l1 + ROOM - this.edge[k]!, this.long[loop]!);
		});
	}

	/** Puts together those crossings of some paths that are crossed in one go: one waits before the
	 * first of them. */
	private bedded(some: (path: number) => boolean): void {
		const { from, loop, l0, l1 } = this.on;
		const on = this.loops.map(() => [] as number[]);
		for (let path = 0; path + 1 < from.length; path++)
			for (let k = from[path]!; k < from[path + 1]!; k++) if (some(path)) on[loop[k]!]!.push(k);
		on.forEach((list, l) => {
			list.sort((a, b) => l0[a]! - l0[b]!);
			const long = this.long[l]!;
			const beds = new Map<number, number>();
			// Twice round, for the seam of the round may lie in the middle of a street.
			let [begin, far] = [0, -Infinity];
			for (let n = 0; n < 2 * list.length; n++) {
				const k = list[n % list.length]!;
				const lap = n < list.length ? 0 : long;
				if (l0[k]! + lap - far > REFUGE) begin = l0[k]! + lap;
				far = Math.max(far, l1[k]! + lap);
				if (!lap) continue;
				const edge = this.before(l, mod(begin - STAND, long));
				this.edge[k] = edge;
				const more = mod(begin - STAND - edge, long);
				beds.set(edge, Math.min(far + ROOM - begin + STAND + more, long));
			}
			this.beds[l]!.push(...[...beds].flat());
		});
	}

	/** Where one waits for something at `at`: there, or before what is crossed in one go with it. */
	private before(loop: number, at: number): number {
		const [beds, long] = [this.beds[loop]!, this.long[loop]!];
		for (let b = 0; b < beds.length; b += 2)
			if (mod(at - beds[b]!, long) < beds[b + 1]!) return beds[b]!;
		return at;
	}

	/** Whether people may stand in line at a place, before a crossing or behind it. */
	private near(loop: number, at: number): boolean {
		const [beds, long] = [this.beds[loop]!, this.long[loop]!];
		for (let b = 0; b < beds.length; b += 2)
			if (mod(at - beds[b]! + QUEUE, long) < beds[b + 1]! + 2 * QUEUE) return true;
		return false;
	}

	/** Lets out everybody who is out at any time of an hour, on a dry day in summer: whoever drives
	 * waits for them in the rain too, so that the same second always shows the same streets. */
	at(hour: number): void {
		if (hour === this.hour) return;
		this.hour = hour;
		this.share.fill(0);
		const some = new Float32Array(this.share.length);
		for (let q = 0; q <= 4; q++) {
			crowdAt({ hour: (hour + q / 4) % 24, season: 'summer', rain: 0, snowfall: 0 }, some);
			for (let i = 0; i < some.length; i++) this.share[i] = Math.max(this.share[i]!, some[i]!);
		}
	}

	/** Whether a party is out in the hour that is driven. */
	out(i: number): boolean {
		return this.rank[i]! < this.share[this.scene[i]!]!;
	}
}

/** Whether only bicycles go on a path. */
function bikesOf({ net, lanes, rails }: Plan): (path: number) => boolean {
	return (path) => path < rails && (net.lanes[path] ?? net.links[path - lanes]!).use === BIKE;
}

/** Those who walk together, told by their seed: eight numbers for up to eight people (crowd.ts). */
function partiesOf(people: readonly Person[]): Person[][] {
	const all = new Map<number, Person[]>();
	for (const p of people) {
		if (!p.loop) continue;
		const key = Math.floor(p.seed / 8);
		const own = all.get(key);
		if (own) own.push(p);
		else all.set(key, [p]);
	}
	return [...all.values()];
}
