// People on foot as those who drive see them. Everybody walks a round at an even pace, so where they
// will be is known: whoever drives asks whether a crossing stays free until the tail is over it.
import { crowdAt, type Person, SCENES } from '../../people/crowd';
import type { Ways } from '../../people/loops';
import type { Plan } from '../network/plan';
import { type Crossings, crossingsOf } from './crossings';

/** Metres before and behind somebody that belong to them: a stride, a pram, a dog on its lead. */
const ROOM = 0.8;

export class Folk {
	readonly on: Crossings;
	/** Who walks on each round, by the metre where they are at second 0. */
	private readonly from: Int32Array;
	private readonly start: Float32Array;
	private readonly rank: Float32Array;
	private readonly scene: Uint8Array;
	private readonly long: Float32Array;
	private readonly pace: Float32Array;
	/** How many of each scene are out in the hour that is driven. */
	private readonly share = new Float32Array(SCENES.length);
	private readonly some = new Float32Array(SCENES.length);
	private hour = -1;

	constructor(plan: Plan, ways: Ways, people: readonly Person[]) {
		this.on = crossingsOf(plan, ways);
		const by = new Map(ways.loops.map((l) => [l, [] as Person[]]));
		for (const p of people) if (p.loop) by.get(p.loop)?.push(p);
		this.long = Float32Array.from(ways.loops, (l) => l.count * l.step);
		this.pace = Float32Array.from(ways.loops, (l) => l.pace);
		const lists = ways.loops.map((l) => {
			const long = l.count * l.step;
			const at = (p: Person) => ((p.start % long) + long) % long;
			return by
				.get(l)!
				.map((p) => ({ at: at(p), p }))
				.sort((a, b) => a.at - b.at);
		});
		this.from = new Int32Array(lists.length + 1);
		lists.forEach((l, i) => (this.from[i + 1] = this.from[i]! + l.length));
		const all = lists.flat();
		this.start = Float32Array.from(all, ({ at }) => at);
		this.rank = Float32Array.from(all, ({ p }) => p.rank);
		this.scene = Uint8Array.from(all, ({ p }) => SCENES.indexOf(p.place));
	}

	/** Lets out everybody who is out at any time of an hour, on a dry day in summer: whoever drives
	 * waits for them in the rain too, so that the same second always shows the same streets. */
	at(hour: number): void {
		if (hour === this.hour) return;
		this.hour = hour;
		this.share.fill(0);
		for (let q = 0; q <= 4; q++) {
			crowdAt({ hour: (hour + q / 4) % 24, season: 'summer', rain: 0, snowfall: 0 }, this.some);
			for (let i = 0; i < this.share.length; i++)
				this.share[i] = Math.max(this.share[i]!, this.some[i]!);
		}
	}

	/** The first crossing of a path that ends beyond `s`; those before it lie behind. */
	first(path: number, s: number): number {
		const { from, p0, p1 } = this.on;
		let [a, b] = [from[path]!, from[path + 1]!];
		const end = b;
		// They are in the order of their beginnings, and none is longer than this.
		while (a < b) {
			const mid = (a + b) >> 1;
			if (p0[mid]! < s - 7) a = mid + 1;
			else b = mid;
		}
		while (a < end && p1[a]! < s) a++;
		return a;
	}

	/** Whether anybody is on crossing `k` at any time between two seconds of the clock. */
	busy(k: number, from: number, to: number): boolean {
		const loop = this.on.loop[k]!;
		const [first, end] = [this.from[loop]!, this.from[loop + 1]!];
		if (first === end) return false;
		const [long, pace] = [this.long[loop]!, this.pace[loop]!];
		const low = this.on.l0[k]! - ROOM - pace * to;
		const wide = this.on.l1[k]! + ROOM - pace * from - low;
		if (wide >= long) return this.anybody(first, end);
		const begin = low - Math.floor(low / long) * long;
		let [a, b] = [first, end];
		while (a < b) {
			const mid = (a + b) >> 1;
			if (this.start[mid]! < begin) a = mid + 1;
			else b = mid;
		}
		for (let n = a - first, turn = 0; n < 2 * (end - first); n++) {
			const i = first + (n % (end - first));
			turn = n >= end - first ? long : 0;
			if (this.start[i]! + turn > begin + wide) return false;
			if (this.rank[i]! < this.share[this.scene[i]!]!) return true;
		}
		return false;
	}

	private anybody(first: number, end: number): boolean {
		for (let i = first; i < end; i++) if (this.rank[i]! < this.share[this.scene[i]!]!) return true;
		return false;
	}
}
