// The Eisbach's water against what photographs and the map say: dark and green instead of blue, foam
// in the share that is asked for, a sheet from wall to wall, drops as high as they are seen to fly.
import { expect, test } from 'bun:test';
import { crestAt, eastAt, STRETCH, WAVE, westAt } from '../engine/eisbach/plan';
import { strips } from '../engine/eisbach/water/foot';
import { grow } from '../engine/eisbach/water/grain';
import { Vector3 } from 'three';
import { crestBow } from '../engine/eisbach/water/material';
import { rows, sheet, sheetFor, UNDER } from '../engine/eisbach/water/sheet';
import { COUNT, flightOf, hopOf } from '../engine/eisbach/water/spray';
import { yearOf } from '../engine/eisbach/water/year';

const SIDE = 128;
const { matter, lean } = grow(SIDE);
const channel = (data: Uint8Array, c: number) =>
	Float32Array.from({ length: SIDE * SIDE }, (_, i) => data[i * 4 + c]! / 255);

test('foam covers the share of the water that is asked for', () => {
	// Lump, lace and clouds are spread evenly: above 0.7 lie three tenths of the picture.
	for (const c of [0, 1, 3])
		for (const share of [0.15, 0.35, 0.6, 0.85]) {
			const above = channel(matter, c).filter((v) => v > 1 - share).length / SIDE ** 2;
			expect(Math.abs(above - share)).toBeLessThan(0.02);
		}
});

test('the pictures repeat without a seam, lean to no side and grow alike twice', () => {
	for (const [data, c] of [
		[matter, 0],
		[matter, 1],
		[lean, 0]
	] as const) {
		const v = channel(data, c);
		const step = (i: number) => {
			let sum = 0;
			for (let j = 0; j < SIDE; j++)
				sum += Math.abs(v[j * SIDE + ((i + 1) % SIDE)]! - v[j * SIDE + i]!);
			return sum / SIDE;
		};
		const inner = Array.from({ length: SIDE - 1 }, (_, i) => step(i));
		expect(step(SIDE - 1)).toBeLessThan(Math.max(...inner) * 1.2);
	}
	for (const c of [0, 1, 2, 3]) {
		const mean = channel(lean, c).reduce((a, b) => a + b, 0) / SIDE ** 2;
		expect(Math.abs(mean - 0.5)).toBeLessThan(0.01);
	}
	expect(grow(SIDE).matter).toEqual(matter);
});

test('the sheet reaches from wall to wall and is dense where the wave stands', () => {
	const near = sheet(104);
	const at = near.getAttribute('position');
	for (let i = 0; i < at.count; i += 7) {
		const [x, z] = [at.getX(i), at.getZ(i)];
		expect(x).toBeGreaterThan(westAt(z) - 1e-3);
		expect(x).toBeLessThan(eastAt(z) + 1e-3);
	}
	const lines = rows();
	expect(lines[0]).toBe(UNDER);
	expect(lines.at(-1)).toBe(STRETCH.north);
	const wave = lines.filter((z) => z < WAVE.at[1] + 5 && z > WAVE.at[1] - 12);
	for (let i = 1; i < wave.length; i++) expect(wave[i - 1]! - wave[i]!).toBeLessThan(0.125);
	expect((eastAt(WAVE.at[1]) - westAt(WAVE.at[1])) / 104).toBeLessThan(0.125);
});

test('water, spray and wet walls keep to their share of the place', () => {
	const triangles = (g: { getIndex(): { count: number } | null }) => g.getIndex()!.count / 3;
	const flying = (COUNT.drops + COUNT.tufts + COUNT.mist) * 2;
	expect(triangles(sheet(104)) + triangles(strips()) + flying).toBeLessThan(95_000);
	expect(triangles(sheet(16, 5))).toBeLessThan(4000);
});

test('a phone gets a quarter of the points, and from afar everybody gets few', () => {
	const [much, some, few] = [sheetFor(10, 'high'), sheetFor(10, 'low'), sheetFor(400, 'high')];
	const points = ([across, coarse]: readonly [number, number]) => across * rows(coarse).length;
	expect(points(some)).toBeLessThan(points(much) * 0.3);
	expect(points(few)).toBeLessThan(points(some) * 0.3);
});

test('the bow the card is told follows the crest of the plan', () => {
	for (let time = 0; time < 40; time += 1.7) {
		// It writes into what it is given, so a frame leaves nothing behind.
		const kept = new Vector3();
		expect(crestBow(time, kept)).toBe(kept);
		const [a, b, c] = kept;
		for (let v = -5.5; v <= 5.5; v += 0.5)
			expect(Math.abs(a + v * (b + v * c) - crestAt(v, time))).toBeLessThan(0.3);
	}
});

test('drops fly 0.3 to 1 m high at most and come down again', () => {
	const hops = Array.from({ length: 200 }, (_, i) => hopOf(i / 199));
	expect(Math.max(...hops)).toBeLessThanOrEqual(1);
	expect(hops.filter((h) => h > 0.3).length).toBeGreaterThan(40);
	// Half of them stay below a hand and a half.
	expect(hops[100]!).toBeLessThan(0.3);
	// Up and back in the time a stone takes: 1 m in 0.9 s.
	expect(flightOf(1)).toBeCloseTo(0.903, 2);
});

test('the water is bottle green to grey-brown in every season, never a pool', () => {
	for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
		const { body, milk } = yearOf({ season });
		for (const [r, g, b] of [body, milk]) {
			expect(b).toBeLessThan(r);
			expect(g).toBeLessThan(r * 1.6);
		}
	}
	const grey = (s: 'summer' | 'winter' | 'autumn') => yearOf({ season: s }).body[1];
	// Measured: the calm tongue is 112 of 255 in May and 19 in November.
	expect(grey('autumn')).toBeLessThan(grey('summer') / 5);
	expect(grey('winter')).toBeLessThan(grey('summer') / 5);
});
