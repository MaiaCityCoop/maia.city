// Lawns seen from high up. The pictures of what grows where reach a kilometre each way and begin anew
// behind it: a cemetery two kilometres off was painted with the streets of the old town, as bare earth.
import { expect, test } from 'bun:test';
import { FIELD_GLSL } from '../engine/meadow/field';
import { shaderOf } from './folk/shader';

type Tools = { knownGreen(across: number, along: number, edge: number): number };
const { knownGreen } = shaderOf<Tools>(FIELD_GLSL, 'knownGreen');
const [DEEP, NOTHING] = [2, -2];

test('past the rim of the widest picture nobody trusts what it says', () => {
	for (const way of [1.0, 1.4, 2.2, -1.0, -3.1])
		for (const edge of [DEEP, 0, NOTHING]) {
			expect(knownGreen(way, 0.2, edge)).toBe(0);
			expect(knownGreen(-0.3, way, edge)).toBe(0);
		}
});

test('within it the pictures have the say, up to the very border of a lawn', () => {
	for (const way of [0, 0.5, -0.89])
		for (const edge of [DEEP, 0.3, 0, -0.5]) expect(knownGreen(way, -way, edge)).toBe(1);
});

test('a lawn whose tile has not come yet is a lawn, not bare earth', () => {
	expect(knownGreen(0.1, 0.4, NOTHING)).toBe(0);
});
