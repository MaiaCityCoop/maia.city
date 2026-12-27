// A pitched roof is made of planes. Every face must have the planned pitch: no stairs, no stripes.
import { expect, test } from 'bun:test';
import { toPath } from '../bake/clip';
import { pitchedRoof } from '../bake/roof';
import { type RoofCount, wrongPitch } from '../bake/roofcount';
import type { Pt } from '../city/geo';
import { asset, outlines } from './read';

const HOUSE_13452 = [
	[0, 0],
	[1.295, 0.2],
	[-0.834, 13.455],
	[-18.249, 10.675],
	[-16.158, -2.357],
	[-13.27, -1.89],
	[-9.609, -24.707],
	[3.625, -22.594]
];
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

test('two walls that are almost parallel meet in a ridge, not in the next county', () => {
	// House 13452 as the map has it: the corner between them once ran off for thirty kilometres.
	const r = ring([13, 24.9], [14.3, 25.2], [12.2, 38.4], [-5.2, 35.6], [-3.1, 22.6]);
	const wing = ring(...(HOUSE_13452 as Pt[]));
	for (const [walls, speeds] of [
		[r, [1, 1, 0, 1, 1]],
		[wing, [1, 1, 0, 1, 1, 1, 0, 1]]
	] as const) {
		const roof = pitchedRoof(walls as typeof r, [[...speeds]], PLAN);
		const x = roof.xz.filter((_, i) => i % 2 === 0);
		const z = roof.xz.filter((_, i) => i % 2);
		expect(Math.max(...x) - Math.min(...x)).toBeLessThan(25);
		expect(Math.max(...z) - Math.min(...z)).toBeLessThan(42);
	}
});

test('no roof of the city reaches farther than two metres beyond its house', () => {
	const { roofAt, roofXZ } = asset('buildings').arrays as Record<string, Uint32Array | Int32Array>;
	const far: number[] = [];
	outlines().list.forEach(({ ring: wall }, i) => {
		const x = [Math.min(...wall.map((p) => p[0])) - 2, Math.max(...wall.map((p) => p[0])) + 2];
		const z = [Math.min(...wall.map((p) => p[1])) - 2, Math.max(...wall.map((p) => p[1])) + 2];
		for (let k = roofAt![i * 2]!; k < (roofAt![i * 2 + 2] ?? roofXZ!.length / 2); k++) {
			const [px, pz] = [roofXZ![k * 2]! / 100, roofXZ![k * 2 + 1]! / 100];
			if (px < x[0]! || px > x[1]! || pz < z[0]! || pz > z[1]!) {
				far.push(i);
				return;
			}
		}
	});
	expect(far).toEqual([]);
});

test('the real roofs of the old town keep their pitch and cover their houses', () => {
	const { pitches } = asset<{ pitches: RoofCount }>('buildings').meta;
	expect(pitches.roofs).toBeGreaterThan(2500);
	expect(pitches.wrong / pitches.roofs).toBeLessThan(0.03);
	expect(pitches.bare / pitches.roofs).toBeLessThan(0.03);
	expect(pitches.steep / pitches.roofs).toBeLessThan(0.03);
});
