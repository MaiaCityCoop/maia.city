// While the way into the street is made the city is there already and is drawn: the picture may halt
// for a moment only, and yet a slow machine must not wait for minutes.
import { expect, test } from 'bun:test';
import { Arrival } from '../engine/render/arrival';
import { lighten } from '../engine/render/carry';

/** Pictures drawn until 2.3 seconds of work are done in pieces of 20 ms, and the most of it that was
 * done after one of them, if every picture takes `each` milliseconds. */
async function within(each: number): Promise<{ pictures: number; most: number }> {
	let now = 0;
	const ahead = { compile: async () => {}, send: () => [][Symbol.iterator]() };
	const arrival = new Arrival(ahead, () => now);
	arrival.begin(100);
	let over = false;
	const work = function* () {
		for (let i = 0; i < 115; i++, yield) now += 20;
	};
	// Two pictures without any work: from them it knows how long one takes.
	let [pictures, most] = [-2, 0];
	const done = () => void (over = true);
	for (; !over && pictures < 500; pictures++) {
		if (pictures === 0) void arrival.queue.add(work()).then(done);
		arrival.start();
		now += each;
		const from = now;
		arrival.step({} as never);
		most = Math.max(most, now - from);
		await Promise.resolve();
	}
	arrival.end();
	return { pictures, most };
}

test('the city halts for a tenth of a second at most, and a slow page does not wait for minutes', async () => {
	lighten(true, 'pocket');
	try {
		expect((await within(25)).most).toBeLessThanOrEqual(120);
		// Where a picture takes a second anyway, as long again may go into the work.
		const { pictures, most } = await within(1000);
		expect(pictures).toBeLessThan(8);
		expect(most).toBeLessThanOrEqual(1020);
	} finally {
		lighten(false);
	}
});
