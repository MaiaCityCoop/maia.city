// What of the places takes seconds to work out and needs neither page nor card: the worker does it
// (stream/builders.ts) while the page goes on drawing. Whoever has no worker works the same out on
// the page, piece by piece, with the same functions; so both are the same to the last number.
import { type Steps, stepsOf } from '../stadium/match/body/steps';
import { play, type Tape } from '../stadium/match/play/tape';
import { cast } from '../wiesn/hill/bavaria';
import { type Cast, castOf } from '../wiesn/hill/bronze';

/** Milliseconds after which other questions get their turn, for the houses somebody runs up to do not
 * wait for a match. The clock decides when to pause and nothing else. */
const LONG = 12;
async function politely<T>(work: Generator<unknown, T>): Promise<T> {
	let since = performance.now();
	for (;;) {
		const { done, value } = work.next();
		if (done) return value;
		if (performance.now() - since < LONG) continue;
		await new Promise((go) => setTimeout(go));
		since = performance.now();
	}
}

export class Sculptor {
	/** The whole afternoon in the stadium, and when every foot comes down in it. */
	async match(): Promise<{ tape: Tape; steps: Steps }> {
		const tape = await politely(play());
		return { tape, steps: await politely(stepsOf(tape)) };
	}

	/** The Bavaria on her stone, near and far. */
	async bavaria(fine: number, plain: number): Promise<[Cast, Cast]> {
		return [castOf(await politely(cast(fine))), castOf(await politely(cast(plain)))];
	}
}
