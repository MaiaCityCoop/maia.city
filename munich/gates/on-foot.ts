// A street for the tests of those who are on foot: one round, one track, and seconds that pass.
import { Folk, type Moment } from '../engine/traffic/folk';
import type { Rounds } from '../engine/traffic/folk/rounds';

export const STEP = 0.2;
export const PACE = 1.3;
/** Metres of the round that are on the rails, and where one waits for them to be free. */
export const [ON, OFF, EDGE] = [50, 54, 49.4] as const;

/** A round of 100 m over one track, 40 m along it, and the parties who walk there. */
export function street(parties: { at: number; tail?: number }[]) {
	const some = [...parties].sort((a, b) => a.at - b.at);
	const [late, gait] = [new Float32Array(some.length), new Float32Array(some.length).fill(1)];
	const now: Moment = { late, gait, clock: new Int32Array(1) };
	const rounds = {
		on: { from: [0, 1], loop: [0], p0: [38], p1: [42], l0: [ON], l1: [OFF] },
		...{ lights: [[]], strips: [[]], long: [100], pace: [PACE], from: [0, some.length] },
		...{ start: some.map(({ at }) => at), tail: some.map(({ tail }) => tail ?? 0) },
		...{ edge: [EDGE], over: [OFF + 0.8 - EDGE], beds: [[EDGE, OFF + 0.8 - EDGE]], out: () => true }
	} as unknown as Rounds;
	const folk = new Folk(rounds, now);
	return { now, rounds, folk, waiting: folk.waiting };
}
export type Street = ReturnType<typeof street>;

/** Lets some seconds pass; `soon` says when the tram is there, seen from each of them. */
export function pass(
	{ now, waiting }: Street,
	seconds: number,
	soon: (t: number) => number,
	see: (t: number) => void = () => {}
): void {
	for (let n = 0; n < seconds / STEP; n++) {
		const t = now.clock[0]! * STEP;
		waiting.look();
		const left = soon(t);
		if (left < 14) waiting.claim(0, Math.max(left, 0));
		waiting.step();
		now.clock[0]!++;
		waiting.look();
		see(t + STEP);
	}
}
