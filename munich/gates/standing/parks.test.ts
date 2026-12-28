// Greens are green: where the map has a park, a cemetery or gardens lies grass and no paving, and the
// cemeteries of Munich stand full of trees although the map has counted none there.
import { expect, test } from 'bun:test';
import { away, type Edge, lay, Near } from '../../bake/beside';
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

const bare = () => ({ known: new Near<Pt>(7), ways: new Near<Edge>(12) });

test('a park nobody mapped the trees of has them along its rim and in groups, not all over', () => {
	const trees = grove('a', [LAWN], HABIT, bare());
	const rim = trees.filter(([x, z]) => Math.min(x, z, 200 - x, 200 - z) < 11).length;
	expect(rim).toBeGreaterThan(40);
	expect(trees.length - rim).toBeGreaterThan(20);
	expect(trees.length).toBeLessThan(280);
	expect(grove('a', [LAWN], HABIT, bare())).toEqual(trees);
});

test('none stands in a hole of the park, beside a tree the map knows or on the edge of a way', () => {
	const pond: Pt[] = [
		[50, 50],
		[50, 150],
		[150, 150],
		[150, 50]
	];
	const there = bare();
	there.known.add([20, 20], [20, 20]);
	lay(there.ways, [0, 30], [200, 30], 1.5);
	const trees = grove('a', [LAWN, pond], { ...HABIT, open: 1, rim: 1, group: 1 }, there);
	expect(trees.length).toBeGreaterThan(200);
	for (const [x, z] of trees) {
		expect(x > 50 && x < 150 && z > 50 && z < 150).toBe(false);
		expect(Math.hypot(x - 20, z - 20)).toBeGreaterThan(6.9);
		expect(Math.abs(z - 30)).toBeGreaterThan(2.89);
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
	// Who walks there does not have to step aside for them.
	const { arrays: ways } = asset('streets');
	const near = new Near<Edge>(12);
	const [info, points] = [ways.info as Uint16Array, ways.points as Int32Array];
	for (let i = 0, p = 0; i < info.length; p += info[i + 4]! * 2, i += 5)
		for (let k = p + 2; k < p + info[i + 4]! * 2; k += 2) {
			const [a, b] = [k - 2, k].map((q): Pt => [points[q]! / 100, points[q + 1]! / 100]);
			lay(near, a!, b!, info[i + 2]! / 20);
		}
	const tight = Array.from(
		{ length: all },
		(_, i): Pt => [at[i * 3 + 1]! / 100, at[i * 3 + 2]! / 100]
	)
		.filter(([x, z]) => Math.hypot(x - 1150, z - 1950) < 200)
		.filter((p) => near.around(p).some((e) => Math.hypot(...away(e, p)) < e.half + 1));
	expect(tight.length).toBeLessThan(6);
	const kinds = [
		[2150, 340],
		[-500, 2235],
		[-205, 1580]
	].map(([x, z]) => nameAt(x!, z!));
	expect(kinds).toEqual(['grass', 'grass', 'grass']);
});
