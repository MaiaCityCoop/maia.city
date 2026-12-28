// When the season changes everybody has something else on. On a phone it is chosen beside the
// pictures, and none of them waits for it.
import { expect, test } from 'bun:test';
import { Vector3 } from 'three';
import type { Season } from '../film/types';
import { Seasons } from '../engine/people/seasons';

const HERE = new Vector3(0, 2, 40);

/** Clothes for a season out of a hundred pieces of work, half a millisecond each. */
function wardrobe() {
	const seen = { now: 0, pieces: 0 };
	function* choose(season: Season): Generator<void, Season> {
		for (let i = 0; i < 100; i++) {
			seen.pieces++;
			seen.now += 0.5;
			yield;
		}
		return season;
	}
	return { seen, choose, clock: () => seen.now };
}

test('on a phone new clothes are chosen a little in every picture, and put on in one', () => {
	const { seen, choose, clock } = wardrobe();
	const seasons = new Seasons(choose, true, 'summer', clock);
	expect([seasons.turn('summer', 0.03, HERE), seen.pieces]).toEqual([undefined, 0]);
	const put: Season[] = [];
	let pictures = 0;
	for (; !put.length && pictures < 200; pictures++) {
		const before = seen.now;
		const on = seasons.turn('winter', 0.03, HERE);
		if (on) put.push(on);
		expect(seen.now - before).toBeLessThanOrEqual(2);
	}
	expect([put, pictures]).toEqual([['winter'], 26]);
	expect([seasons.turn('winter', 0.03, HERE), seen.pieces]).toEqual([undefined, 100]);
});

test('whoever changes their mind meanwhile sees only the last season', () => {
	const { choose, clock } = wardrobe();
	const seasons = new Seasons(choose, true, 'summer', clock);
	seasons.turn('summer', 0.03, HERE);
	for (let k = 0; k < 10; k++) expect(seasons.turn('winter', 0.03, HERE)).toBe(undefined);
	const put: Season[] = [];
	for (let k = 0; k < 60; k++) put.push(...[seasons.turn('spring', 0.03, HERE) ?? []].flat());
	expect(put).toEqual(['spring']);
});

test('nobody comes into a winter in what they wear in summer', () => {
	const { choose, clock } = wardrobe();
	expect(new Seasons(choose, true, 'summer', clock).turn('winter', 0.03, HERE)).toBe('winter');
});

test('a story that goes on in winter elsewhere shows them in winter from the first picture on', () => {
	const { choose, clock } = wardrobe();
	const seasons = new Seasons(choose, true, 'summer', clock);
	const there = new Vector3(300, 60, -80);
	seasons.turn('summer', 0.03, HERE);
	expect(seasons.turn('winter', 0.03, there)).toBe('winter');
	// Whoever walks or flies on meanwhile has not been cut away.
	expect(seasons.turn('spring', 0.03, there.clone().setX(305))).toBe(undefined);
	expect(seasons.turn('spring', 0.03, HERE)).toBe('spring');
});

test('a cut, and every picture of a computer, has them at once', () => {
	const { choose, clock } = wardrobe();
	expect(new Seasons(choose, true, 'summer', clock).turn('autumn', 0, HERE)).toBe('autumn');
	expect(new Seasons(choose, false, 'summer', clock).turn('autumn', 0.03, HERE)).toBe('autumn');
});
