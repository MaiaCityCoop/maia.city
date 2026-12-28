// Somebody walks through the first picture while the rest of the city is being built. The picture is
// theirs: what is built gets four milliseconds of a frame, and more only while nobody moves.
import { expect, test } from 'bun:test';
import type { Frame } from '../engine/part';
import { Arrival } from '../engine/render/arrival';
import { lighten } from '../engine/render/carry';

/** Milliseconds of work a frame gets that takes `own` to draw, on a phone and on a computer. */
function share(stirs: boolean | undefined, own: number, late = 0): number {
	let now = 0;
	const arrival = new Arrival({ compile: async () => {}, send: function* () {} }, () => now);
	arrival.begin();
	arrival.stirs = stirs;
	void arrival.queue.add(
		(function* () {
			for (; ; now += 1) yield;
		})()
	);
	let worked = 0;
	for (let i = 0; i < 4; i++) {
		arrival.start();
		now += own;
		const before = now;
		arrival.step({} as Frame);
		worked = now - before;
		now += late;
	}
	arrival.end();
	return worked;
}

test('whoever moves has the picture, whoever rests leaves more of it to the city', () => {
	for (const small of [false, true]) {
		lighten(small);
		try {
			expect(share(true, 9)).toBeLessThanOrEqual(5);
			expect(share(false, 9)).toBeGreaterThan(12);
			expect(share(false, 9)).toBeLessThan(20);
			// What streams has had of the frame counts as well: the two share one allowance.
			expect(share(false, 30)).toBeLessThanOrEqual(5);
			// A machine on which every picture is late would never have a city.
			expect(share(true, 20, 200)).toBeGreaterThan(90);
		} finally {
			lighten(false);
		}
	}
});

test('before anybody can move it is as ever: a phone draws seldom and builds', () => {
	lighten(true);
	try {
		expect(share(undefined, 9)).toBeGreaterThan(300);
	} finally {
		lighten(false);
	}
});
