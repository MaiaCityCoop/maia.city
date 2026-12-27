// Crowns hide the sky like houses do, only not all of it: the floor of a wood is dark, a lawn is not.
import { expect, test } from 'bun:test';
import { crownAt, crownPicture, LEAFY, REACH, SIDE } from '../engine/render/crowns';

const flat = () => 0;
const trees = [
	{ x: 0, z: 0, tall: 20, wide: 16 },
	{ x: 200, z: 200, tall: 6, wide: 3 }
];
const map = crownPicture(trees, flat);

test('under a crown the map says so, with the height of its top', () => {
	const under = crownAt(map, 0, 0);
	expect(under.cover).toBeGreaterThan(0.95);
	expect(under.top).toBeCloseTo(20, 0);
	expect(crownAt(map, 40, 0).cover).toBe(0);
});

test('a small tree covers its small share and no more', () => {
	let sum = 0;
	const texel = (2 * REACH) / SIDE;
	for (let a = -4; a <= 4; a++)
		for (let b = -4; b <= 4; b++) sum += crownAt(map, 200 + a * texel, 200 + b * texel).cover;
	expect(sum * texel * texel).toBeGreaterThan(Math.PI * 1.5 ** 2 * 0.7);
	expect(sum * texel * texel).toBeLessThan(Math.PI * 1.5 ** 2 * 1.3);
});

test('leaves take two thirds to three quarters of the sky, bare twigs a quarter', () => {
	expect(LEAFY.summer).toBeGreaterThanOrEqual(0.65);
	expect(LEAFY.summer).toBeLessThanOrEqual(0.75);
	expect(LEAFY.winter).toBeCloseTo(0.25, 2);
});

test('trees beyond the map are left out quietly', () => {
	expect(() => crownPicture([{ x: 9000, z: 0, tall: 20, wide: 16 }], flat)).not.toThrow();
});
