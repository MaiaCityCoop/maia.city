// Whoever comes past somebody with a hand out: who of them has a heart, and who of those can stop.
import { chance, type Kind } from '../traffic/sim/kinds';
import { VEHICLES } from '../traffic/sim/state';
import { STEP } from './ahead';
import { taxiFor } from './call';
import type { Halt } from './kerb';
import { isTaxi } from './lift';
import { TAKERS, takerOf } from './kinds/road';
import type { Taker } from './kinds/taker';
import type { Foot } from './landing';
import type { Lifts } from './lifts';
import type { Stop } from './pull';
import { appears } from './tour';

/** Somebody who might stop; with a `who` of -1 one the traffic does not know. */
export type Try = {
	who: number;
	taker: Taker;
	make: Kind;
	halt: Halt;
	/** It does not come out of its place in the traffic, but from round a corner. */
	called?: boolean;
};

/** Seconds that have to be known before anybody is looked for. */
const KNOWN = 24;
/** How many stops are thought through in one step of the traffic. */
const THINKS = 1;
/** Seconds a guest sits in a car at the kerb before it goes on; longer only for want of better. */
const SOON = 14;
/** One in so many who pass unseen is a motorcycle or a rickshaw. */
const STRANGE = 0.22;

/** Seconds after which an empty taxi comes, if nobody else has. */
const CALLED = 7;
/** Seconds after which one gets into a car that soon leaves the drawn city, too. */
const PATIENT = 60;

export class Seeker {
	/** How often somebody has held out a hand: whoever drove past may stop the next time. */
	private hails = 0;
	private tries: Try[] = [];
	private asked = -99;
	/** The second since which the hand is out, and how long that is. */
	private since = 0;
	private waited = 0;

	constructor(private readonly lifts: Lifts) {}

	begin(time: number): void {
		this.since = time;
		this.hails++;
		this.tries.length = 0;
		this.asked = -99;
	}

	/** Goes on looking; gives back the first who can stop. */
	find(step: number, hand: Foot): [Try, Stop] | null {
		const { lifts, tries } = this;
		const time = step * STEP;
		this.waited = time - this.since;
		lifts.pull.anyway = this.waited > PATIENT;
		if (lifts.ahead.seconds(time) < KNOWN) return null;
		if (!tries.length && time - this.asked > 2) {
			this.asked = time;
			this.list(step, hand);
		}
		if (this.waited > CALLED && ['car', 'taxi', null].includes(lifts.wants)) {
			const taxi = taxiFor(lifts, hand, step + 1, lifts.sees);
			if (taxi) return taxi;
		}
		for (let n = 0; n < THINKS && this.tries.length; n++) {
			const next = this.tries.shift()!;
			if (next.who >= 0 && lifts.away(next.who)) continue;
			const stop = this.stop(next, step);
			if (!stop || (stop.waits > SOON && this.waited < SOON * 3)) continue;
			this.tries.length = 0;
			return [next, stop];
		}
		return null;
	}

	private stop({ who, taker, make, halt }: Try, step: number): Stop | null {
		const { pull, places, sees } = this.lifts;
		const body = taker.body(make);
		const least = taker.opens + (taker.room(make).doors[0]!.takes ?? 2) + taker.settles + 3;
		if (who >= 0) return pull.stop(who, halt, body, step + 1, least);
		const may = (h: Halt) => places.steps(h, taker, make);
		return appears(pull, halt, body, step + 1, least, sees, may);
	}

	/** Everybody who will come past and has a heart for somebody at the kerb, first come first. */
	private list(step: number, hand: Foot): void {
		const { lifts, hails } = this;
		const { world, pull, places, wants } = lifts;
		const motor = lifts.cars && this.waited < PATIENT;
		const list: (Try & { pass: number; far: number })[] = [];
		const known = new Map<string, Halt[]>();
		for (let i = 0; i < VEHICLES; i++) {
			if (lifts.away(i) || world.now.path[i] === -1) continue;
			const make = world.kinds[i]!;
			const taker = this.who(i, make);
			const taxi = !!taker && !taker.stranger && isTaxi(i, make);
			if (motor && (taker?.stranger || taker?.kind === 'bicycle')) continue;
			if (!taker || (wants && taker.kind !== wants && !(taxi && wants === 'taxi'))) continue;
			// The longer somebody stands there, the more have a heart. A taxi stops for a living.
			const willing = taxi ? 1 : taker.willing + this.waited / 90;
			if (!lifts.kind && chance(i, hails, 3) > willing) continue;
			const key = taker.kind + make;
			let halts = known.get(key);
			if (!halts) known.set(key, (halts = places.halts(taker, make, hand)));
			for (const [far, halt] of halts.entries()) {
				const pass = pull.reaches(i, halt, taker.body(make), step + 1);
				if (pass !== -1) list.push({ who: i, taker, make, halt, pass, far });
			}
		}
		for (const [k, taker] of TAKERS.entries()) {
			const named = wants === taker.kind;
			if (!taker.stranger || motor || (wants && !named)) continue;
			if (!named && chance(k, step, hails) > STRANGE) continue;
			const make = taker.from[0]!;
			for (const halt of places.halts(taker, make, hand))
				list.push({ who: -1, taker, make, halt, pass: step + chance(k, step, 9) * 200, far: 0 });
		}
		// Whoever comes first is asked first, and for the place nearest to the walker.
		list.sort((a, b) => a.pass + a.far * 6 - (b.pass + b.far * 6) || a.who - b.who);
		this.tries = list.slice(0, 40);
	}

	/** Who sits in vehicle `i`; one that nobody sees may turn out to be somebody else. */
	private who(i: number, make: Kind): Taker | undefined {
		const { wants, unseen } = this.lifts;
		const named = TAKERS.some((t) => t.kind === wants && t.stranger);
		const strange = named || chance(i, this.hails, 5) < STRANGE;
		return (strange && unseen(i) && takerOf(make, true)) || takerOf(make, false);
	}
}
