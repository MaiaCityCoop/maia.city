// A pitched roof is made of planes. Every face must have the planned pitch: no stairs, no stripes.
import { expect, test } from 'bun:test';
import { toPath } from '../bake/clip';
import { pitchedRoof } from '../bake/roof';
import { type RoofCount, wrongPitch } from '../bake/roofcount';
import type { Pt } from '../city/geo';
import { asset } from './read';

const PLAN = { slope: 0.95, maxHeight: 8 };
const ring = (...p: Pt[]) => [toPath(p)];
const free = (r: ReturnType<typeof ring>) => r.map((p) => p.map(() => 1));

test('a free rectangular house has a hipped roof with one pitch', () => {
	const r = ring([0, 0], [20, 0], [20, 12], [0, 12]);
	const roof = pitchedRoof(r, free(r), PLAN);
	expect(roof.top).toBeCloseTo(6 * PLAN.slope, 0);
	expect(wrongPitch(roof, PLAN.slope)).toBeLessThan(0.02);
});

test('a house between two neighbours has a gable against each', () => {
	const r = ring([0, 0], [14, 0], [14, 11], [0, 11]);
	const roof = pitchedRoof(r, [[1, 0, 1, 0]], PLAN);
	expect(roof.top).toBeCloseTo(5.5 * PLAN.slope, 0);
	expect(wrongPitch(roof, PLAN.slope)).toBeLessThan(0.02);
});

test('a corner house and a crooked old house keep one pitch', () => {
	const corner = ring([0, 0], [24, 0], [24, 11], [11, 11], [11, 26], [0, 26]);
	const crooked = ring([0, 0], [13.2, 1.1], [15.8, 9.4], [12.9, 14.6], [1.7, 12.2]);
	for (const r of [corner, crooked])
		expect(wrongPitch(pitchedRoof(r, free(r), PLAN), PLAN.slope)).toBeLessThan(0.03);
});

test('rows of houses at any angle keep one pitch', () => {
	for (let turn = 3; turn < 90; turn += 7) {
		const a = (turn * Math.PI) / 180;
		const spin = ([x, z]: Pt): Pt => [
			x * Math.cos(a) - z * Math.sin(a),
			x * Math.sin(a) + z * Math.cos(a)
		];
		const r = ring(
			...(
				[
					[0, 0],
					[14.3, 0.4],
					[13.9, 11.7],
					[-0.6, 11.2]
				] as Pt[]
			).map(spin)
		);
		const roof = pitchedRoof(r, [[1, 0, 1, 0]], PLAN);
		expect([turn, wrongPitch(roof, PLAN.slope) < 0.03]).toEqual([turn, true]);
	}
});

test('the real roofs of the old town keep their pitch and cover their houses', () => {
	const { pitches } = asset<{ pitches: RoofCount }>('buildings').meta;
	expect(pitches.roofs).toBeGreaterThan(2500);
	expect(pitches.wrong / pitches.roofs).toBeLessThan(0.03);
	expect(pitches.bare / pitches.roofs).toBeLessThan(0.03);
	expect(pitches.steep / pitches.roofs).toBeLessThan(0.03);
});
