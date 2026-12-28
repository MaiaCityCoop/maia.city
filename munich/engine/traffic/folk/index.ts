// People on foot as those who drive see them, and as they see what drives. Everybody walks a round
// at an even pace, so where they will be is known: whoever drives asks whether a crossing stays free
// until the tail is over it. A tram does not wait for a gap: it says when it will be there, whoever
// is not on the rails yet lets it pass (wait.ts), and it brakes for those who are.
import type { State } from '../sim/state';
import type { Crossings } from './crossings';
import { ROOM, type Rounds } from './rounds';
import { SET_OUT, Waiting } from './wait';

/** Who walks slower than this share of their pace stands. */
export const STANDS = 0.1;

const mod = (v: number, n: number) => v - Math.floor(v / n) * n;

/** What changes about the people while the traffic runs. */
export type Moment = Pick<State, 'late' | 'gait' | 'clock'>;

export class Folk {
	readonly on: Crossings;
	readonly waiting: Waiting;

	constructor(
		readonly rounds: Rounds,
		private readonly now: Moment
	) {
		this.on = rounds.on;
		this.waiting = new Waiting(rounds, now);
	}

	/** The same people in another copy of the traffic. */
	among(now: Moment): Folk {
		return new Folk(this.rounds, now);
	}

	/** Lets out everybody who is out in an hour. */
	at(hour: number): void {
		this.rounds.at(hour);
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
		const { rounds, on } = this;
		const loop = on.loop[k]!;
		const [first, end] = [rounds.from[loop]!, rounds.from[loop + 1]!];
		if (first === end) return false;
		const [long, pace] = [rounds.long[loop]!, rounds.pace[loop]!];
		// Where the foremost of a party was at second 0 who is there first, and who is there last.
		const low = on.l0[k]! - ROOM - pace * to;
		const wide = on.l1[k]! + ROOM - pace * from - low;
		if (wide >= long) return this.anybody(first, end);
		if (this.waiting.behind[loop]) return this.strays(k, low, wide);
		const begin = mod(low, long);
		const { start, tail } = rounds;
		let [a, b] = [first, end];
		while (a < b) {
			const mid = (a + b) >> 1;
			if (start[mid]! < begin) a = mid + 1;
			else b = mid;
		}
		for (let n = a - first; n < 2 * (end - first); n++) {
			const i = first + (n % (end - first));
			const at = start[i]! + (n >= end - first ? long : 0);
			if (at > begin + wide + LONGEST) return false;
			if (at - tail[i]! <= begin + wide && rounds.out(i)) return true;
		}
		return false;
	}

	/** The same where some are behind their plan: each is asked for by itself, and whoever stands on
	 * the crossing now stays there for as long as anybody can tell. */
	private strays(k: number, low: number, wide: number): boolean {
		const { rounds, now, on } = this;
		const loop = on.loop[k]!;
		const [long, end] = [rounds.long[loop]!, rounds.from[loop + 1]!];
		for (let i = rounds.from[loop]!; i < end; i++) {
			if (!rounds.out(i)) continue;
			const tail = rounds.tail[i]!;
			if (mod(rounds.start[i]! - now.late[i]! - low, long) <= wide + tail) return true;
			if (now.gait[i]! > STANDS) continue;
			const into = mod(this.waiting.spot(loop, i) - on.l0[k]! + ROOM, long);
			if (into < on.l1[k]! - on.l0[k]! + 2 * ROOM + tail) return true;
		}
		return false;
	}

	private anybody(first: number, end: number): boolean {
		for (let i = first; i < end; i++) if (this.rounds.out(i)) return true;
		return false;
	}

	/** Whether somebody who has set out over crossing `k` is on it at any time between so many
	 * seconds from now. Whoever still waits for it does not count: they let the tram pass. */
	across(k: number, from: number, to: number): boolean {
		const { rounds, on } = this;
		const loop = on.loop[k]!;
		const [long, pace, end] = [rounds.long[loop]!, rounds.pace[loop]!, rounds.from[loop + 1]!];
		const over = rounds.over[k]!;
		// Metres from where one waits to the crossing itself.
		const before = over - (on.l1[k]! - on.l0[k]! + 2 * ROOM);
		for (let i = rounds.from[loop]!; i < end; i++) {
			const into = mod(this.waiting.spot(loop, i) - rounds.edge[k]!, long);
			const end = over + rounds.tail[i]!;
			if (into < SET_OUT || into >= end || !rounds.out(i)) continue;
			// Whoever has to stand on it for a moment stays for as long as anybody can tell.
			if (this.now.gait[i]! < STANDS && into > before) return true;
			if ((before - into) / pace < to && (end - into) / pace > from) return true;
		}
		return false;
	}
}

/** Metres from the first of a party to the last, at the most. */
const LONGEST = 2;
