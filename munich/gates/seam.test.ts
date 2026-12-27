// Lake and city are two grounds; these are the promises that let one walk from one to the other.
import { expect, test } from 'bun:test';
import { WORLD } from '../city/geo';
import { BOX, groundAt } from '../engine/lake/place';
import { inLake, lakeOnly, plantsElsewhere, seamed } from '../engine/lake/seam';
import { greenOf } from '../engine/lake/shore/green';
import { heightsOf, planOf } from '../engine/lake/shore/plan';
import { atLake, middleOf } from '../engine/landmarks/replaced';
import { nothing, REACH } from '../engine/meadow/contract';
import { withMap } from '../engine/meadow/lake';
import { asset, ground, outlines } from './read';

const plain = ground();
const height = seamed(plain);
const round = () => {
	const out: [number, number, number, number][] = [];
	for (let z = BOX.minZ; z <= BOX.maxZ; z += 8) out.push([BOX.minX, z, -1, 0], [BOX.maxX, z, 1, 0]);
	for (let x = BOX.minX; x <= BOX.maxX; x += 8) out.push([x, BOX.minZ, 0, -1], [x, BOX.maxZ, 0, 1]);
	return out;
};

test('nobody trips where the lake begins', () => {
	const steps = round().map(([x, z, a, b]) =>
		Math.abs(height(x + a * 0.05, z + b * 0.05) - height(x - a * 0.05, z - b * 0.05))
	);
	expect(Math.max(...steps)).toBeLessThan(0.05);
	// Without the seam it is a cliff.
	expect(
		Math.max(...round().map(([x, z]) => Math.abs(plain(x, z) - groundAt(x, z))))
	).toBeGreaterThan(3);
});

test('the way down is no steeper than a park', () => {
	const slopes = round().flatMap(([x, z, a, b]) =>
		[10, 30, 50, 70].map(
			(d) =>
				Math.abs(height(x + a * (d + 5), z + b * (d + 5)) - height(x + a * d, z + b * d)) / 5 -
				Math.abs(plain(x + a * (d + 5), z + b * (d + 5)) - plain(x + a * d, z + b * d)) / 5
		)
	);
	expect(Math.max(...slopes)).toBeLessThan(0.15);
});

test('the old town stands where it stood', () => {
	for (const [x, z] of [
		[0, 0],
		[900, -900],
		[1147, -1405],
		[1235, -1686]
	] as const)
		expect(height(x, z)).toBe(plain(x, z));
});

test('no tree stands twice at the lake', () => {
	const { arrays } = asset('props');
	const left = plantsElsewhere(arrays);
	const { at, trees } = left as unknown as { at: Int32Array; trees: Uint16Array };
	// Lamps and bins stand in the same list; given a crown, each would shed leaves on the paving.
	const things = (list: Int32Array, crowns: Uint16Array) => (list.length - crowns.length) / 3;
	const [before, crowns] = [arrays.at as Int32Array, arrays.trees as Uint16Array];
	expect(things(at, trees)).toBeGreaterThan(3000);
	expect(things(at, trees)).toBeLessThanOrEqual(things(before, crowns));
	for (let i = 0; i < trees.length; i += 3) if (!trees[i + 1]) throw new Error('a tree of no size');
	expect(at.length).toBeLessThan((arrays.at as Int32Array).length);
	for (let i = 0; i < at.length; i += 3)
		if (inLake(at[i + 1]! / 100, at[i + 2]! / 100))
			throw new Error(`tree ${i / 3} stands in the lake's box`);
});

test('the Seehaus stands once: the boxes of the map give way to it', () => {
	const { list } = outlines();
	const gone = atLake(list);
	expect(gone.size).toBeGreaterThanOrEqual(4);
	expect(gone.size).toBeLessThan(9);
	for (const { i, ring } of list) if (gone.has(i)) expect(inLake(...middleOf(ring))).toBe(true);
});

test('the lake grows grass on its own ground only, never on the streets of the city', () => {
	const { arrays } = asset('lake');
	const plan = planOf(arrays.plan as Uint8Array, heightsOf(arrays.high as Int16Array));
	const green = lakeOnly(withMap(greenOf(plan), plan));
	const out = nothing();
	let grown = 0;
	for (let z = WORLD.minZ; z <= WORLD.maxZ; z += 37)
		for (let x = WORLD.minX; x <= WORLD.maxX; x += 37) {
			const { edge } = green(x, z, out);
			if (inLake(x, z)) grown += edge > 0 ? 1 : 0;
			else expect([x, z, edge]).toEqual([x, z, -REACH]);
		}
	expect(grown).toBeGreaterThan(50);
});
