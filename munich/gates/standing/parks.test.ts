// Greens are green: where the map has a park, a cemetery or gardens lies grass and no paving, and the
// cemeteries of Munich stand full of trees although the map has counted none there.
import { expect, test } from 'bun:test';
import { Near } from '../../bake/beside';
import { grove } from '../../bake/parks';
import type { Pt } from '../../city/geo';
import { asset } from '../read';
import { nameAt } from './ground';

const HABIT = { apart: 10, open: 0.1, rim: 0.9, group: 0.9 };
const LAWN: Pt[] = [
	[0, 0],
	[200, 0],
	[200, 200],
	[0, 200]
];

test('a park nobody mapped the trees of has them along its rim and in groups, not all over', () => {
	const trees = grove('a', [LAWN], HABIT, new Near<Pt>(7));
	const rim = trees.filter(([x, z]) => Math.min(x, z, 200 - x, 200 - z) < 11).length;
	expect(rim).toBeGreaterThan(40);
	expect(trees.length - rim).toBeGreaterThan(20);
	expect(trees.length).toBeLessThan(280);
	expect(grove('a', [LAWN], HABIT, new Near<Pt>(7))).toEqual(trees);
});

test('none stands in a hole of the park or beside a tree the map knows', () => {
	const pond: Pt[] = [
		[50, 50],
		[50, 150],
		[150, 150],
		[150, 50]
	];
	const known = new Near<Pt>(7);
	known.add([20, 20], [20, 20]);
	const trees = grove('a', [LAWN, pond], { ...HABIT, open: 1, rim: 1, group: 1 }, known);
	expect(trees.length).toBeGreaterThan(200);
	for (const [x, z] of trees) {
		expect(x > 50 && x < 150 && z > 50 && z < 150).toBe(false);
		expect(Math.hypot(x - 20, z - 20)).toBeGreaterThan(6.9);
	}
});

test('the cemeteries are woods with graves, and gardens are no car park', () => {
	const { arrays } = asset('props');
	const at = arrays.at as Int32Array;
	const all = (arrays.trees as Uint16Array).length / 3;
	const within = ([x, z]: Pt, reach: number) => {
		let n = 0;
		for (let i = 0; i < all; i++)
			if (Math.hypot(at[i * 3 + 1]! / 100 - x, at[i * 3 + 2]! / 100 - z) < reach) n++;
		return n;
	};
	// Ostfriedhof, both old cemeteries of the centre: trees within 60 metres, 1.1 hectares.
	const count = [
		[1150, 1950],
		[-820, 1050],
		[-400, -1810]
	].map((p) => within(p as Pt, 60));
	expect(Math.min(...count)).toBeGreaterThan(45);
	const kinds = [
		[2150, 340],
		[-500, 2235],
		[-205, 1580]
	].map(([x, z]) => nameAt(x!, z!));
	expect(kinds).toEqual(['grass', 'grass', 'grass']);
});
