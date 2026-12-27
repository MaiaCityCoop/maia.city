// The wave's place in the city: one land, one water, one of every tree, and no step between them.
import { expect, test } from 'bun:test';
import { STRETCH, shapeAt, ZERO } from '../engine/eisbach/plan';
import {
	apart,
	atWave,
	BEND,
	besideWave,
	clearOfWave,
	HOME,
	southOf,
	waveLand
} from '../engine/eisbach/seam';
import { growGorge } from '../engine/eisbach/place';
import { PARTS } from '../engine/parts';
import { Sheet } from '../engine/water/sheet';
import type { WaterMeta } from '../engine/water/file';
import { asset, ground } from './read';

const plain = ground();
const land = waveLand(plain);

test('nobody trips where the wave begins', () => {
	const steps: number[] = [];
	const step = (x: number, z: number, a: number, b: number) =>
		steps.push(Math.abs(land(x + a * 0.05, z + b * 0.05) - land(x - a * 0.05, z - b * 0.05)));
	for (let z = HOME.north; z < southOf(HOME.west); z += 1) step(HOME.west, z, 1, 0);
	for (let z = HOME.north; z < southOf(HOME.east); z += 1) step(HOME.east, z, 1, 0);
	for (let x = HOME.west; x <= HOME.east; x += 1) step(x, HOME.north, 0, 1);
	for (let x = HOME.west; x <= HOME.east; x += 1) step(x, southOf(x), 0, 1);
	expect(Math.max(...steps)).toBeLessThan(0.08);
});

test('the pavement that is drawn does not sag where a triangle reaches down to the bank', () => {
	const drawn = besideWave(land);
	for (let x = HOME.west + 10; x < HOME.east - 10; x += 3) {
		const z = southOf(x);
		expect(drawn(x, z + 3)).toBe(land(x, z + 3));
		// Three metres inside, where the bank lies more than a metre lower.
		const middle = (drawn(x, z + 2) + drawn(x, z - 2)) / 2;
		expect(Math.abs(middle - land(x, z))).toBeLessThan(0.07);
	}
});

test('and in the corner the drawn wood does not climb with the pavement', () => {
	const drawn = besideWave(land);
	// Triangles from here reach far into the wood in the west, which meets the wave's own there.
	expect(drawn(884, -679.9) - land(884, -679.9)).toBeLessThan(0.6);
	for (let z = HOME.north + 1; z < southOf(HOME.west) - 6; z += 2)
		expect(drawn(HOME.west + 1, z)).toBe(land(HOME.west + 1, z));
});

test('the street rises to the bridge no steeper than a street, and the city stays as it was', () => {
	for (let x = HOME.west; x <= HOME.east; x += 4)
		for (let d = 1; d < BEND + 4; d += 2) {
			const z = southOf(x) + d;
			const more = (land(x, z) - plain(x, z) - land(x, z + 1) + plain(x, z + 1)) / 1;
			expect(Math.abs(more)).toBeLessThan(0.05);
		}
	for (const [x, z] of [
		[840, -700],
		[911, -625],
		[911, -765],
		[975, -700]
	] as const)
		expect(land(x, z)).toBe(plain(x, z));
});

test('no tree of the city stands in the wood of the wave', () => {
	const { arrays } = asset('props');
	const left = clearOfWave(arrays) as unknown as { at: Int32Array; trees: Uint8Array };
	const all = (arrays.at as Int32Array).length;
	// Only trees have a crown: a bin or a lamp in the same list may not be given one.
	expect(left.trees.every((v, i) => i % 3 !== 1 || v > 0)).toBe(true);
	expect(left.at.length).toBeLessThan(all);
	expect(left.at.length).toBeGreaterThan(all - 3 * 60);
	for (let i = 0; i < left.at.length; i += 3)
		expect(atWave(left.at[i + 1]! / 100, left.at[i + 2]! / 100)).toBe(false);
});

test('the stream runs on where the city takes it over', () => {
	const { meta, arrays } = asset<WaterMeta>('water');
	const sheet = new Sheet(meta, arrays, plain);
	const mine = { h: 0, foam: 0, glass: 0, speed: 0 };
	for (let x = 907; x < 917; x += 1) {
		const z = STRETCH.north;
		expect(sheet.read(x, z)).toBe(true);
		shapeAt(x, z, 4, mine);
		expect(Math.abs(sheet.here.level - ZERO - mine.h)).toBeLessThan(0.06);
		expect(mine.foam).toBeLessThan(0.02);
	}
	// The city draws no water where the wave's own is, bridge and vault included.
	expect(apart.holds(911, -680)).toBe(true);
	expect(apart.holds(911, -662)).toBe(true);
	expect(apart.holds(911, STRETCH.north - 2)).toBe(false);
});

test('the vault under the pavement has a roof one can stand on, and the ground runs on below the city', () => {
	const { solid, earth } = growGorge(land);
	const [at, up] = [solid.attributes.position!, solid.attributes.normal!];
	const roof: number[] = [];
	for (let i = 0; i < at.count; i++) {
		const [x, y, z] = [at.getX(i), at.getY(i) - ZERO, at.getZ(i)];
		// A bicycle leans on the parapet in the middle.
		if (z > southOf(x) + 0.7 && y > 2.4 && x < 917 && Math.abs(x - 911) > 1.5)
			roof.push(up.getY(i));
	}
	expect(roof.length).toBeGreaterThan(30);
	// It lies on the pavement, and only its edges stand upright.
	expect(Math.min(...roof)).toBeGreaterThan(-0.1);
	expect(roof.filter((y) => y > 0.95).length).toBeGreaterThan(roof.length / 2);
	const land_ = earth.attributes.position!;
	let below = 0;
	for (let i = 0; i < land_.count; i++) {
		const [x, z] = [land_.getX(i), land_.getZ(i)];
		const out = z - southOf(x);
		if (x < 919 || x > 937 || out < 1 || out > 2) continue;
		below++;
		expect(land_.getY(i)).toBeLessThan(land(x, z) - 0.02);
		expect(land_.getY(i)).toBeGreaterThan(land(x, z) - 0.15);
	}
	expect(below).toBeGreaterThan(4);
});

test('the wave is a part of the city', () => {
	expect(PARTS.some(({ name }) => name === 'Eisbach wave')).toBe(true);
});
