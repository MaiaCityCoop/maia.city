// An empty taxi for somebody at the kerb whom nobody takes along: as if one had been called. It
// comes from round a corner where nobody sees it begin, in the body of a taxi of the traffic that
// nobody sees just then either.
import type { Kind } from '../traffic/sim/kinds';
import { VEHICLES } from '../traffic/sim/state';
import type { Halt } from './kerb';
import { takerOf } from './kinds/road';
import type { Foot } from './landing';
import { isTaxi } from './lift';
import type { Lifts } from './lifts';
import type { Sees, Stop } from './pull';
import type { Try } from './seek';
import { appears } from './tour';

/** Seconds a guest sits in it before it goes on; longer, and another one is asked. */
const SOON = 20;
/** Seconds it may take to come: one that stands at two red lights on the way is no help. */
const THERE = 30;

/** The first taxi that can come to a hand at the kerb from step `from` on, or null. */
export function taxiFor(lifts: Lifts, hand: Foot, from: number, sees: Sees): [Try, Stop] | null {
	const { world, pull, places } = lifts;
	const asked = new Set<Kind>();
	for (let k = 0; k < VEHICLES; k++) {
		const who = (from * 7 + k) % VEHICLES;
		const make = world.kinds[who]!;
		if (asked.has(make) || !isTaxi(who, make)) continue;
		const taker = takerOf(make, false);
		if (!taker || lifts.away(who) || !lifts.unseen(who)) continue;
		asked.add(make);
		const body = taker.body(make);
		const least = taker.opens + (taker.room(make).doors[0]!.takes ?? 2) + taker.settles + 3;
		const may = (h: Halt) => places.steps(h, taker, make);
		for (const halt of places.halts(taker, make, hand)) {
			const stop = appears(pull, halt, body, from, least, sees, may, THERE);
			if (stop && stop.waits < SOON) return [{ who, taker, make, halt, called: true }, stop];
		}
	}
	return null;
}
