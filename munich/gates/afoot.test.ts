import { expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { afoot } from '../film/afoot';
import { outlines } from './read';

test('a camera at eye height never stands in a house', () => {
	const walls = new Walls(outlines().list);
	// These two are inside houses beside Neuhauser Strasse and Gaertnerplatz.
	for (const [x, z] of [
		[-280, -55],
		[-10, 560]
	] as const) {
		expect(walls.blocks(x, z)).toBe(true);
		const [px, pz] = afoot(walls, x, z);
		expect(walls.blocks(px, pz, 2)).toBe(false);
		expect(Math.hypot(px - x, pz - z)).toBeLessThan(40);
	}
	// Marienplatz is free, so there it stays where it was put.
	expect(afoot(walls, 0, 0)).toEqual([0, 0]);
});
