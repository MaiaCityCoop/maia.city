// The place before a gateway stays free: whoever comes along the pavement gets in, because no car
// is parked across the mouth and no café, stall or bench stands in it.
import { beforeAll, expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { openPassages } from '../engine/landmarks/passages';
import type { Baked } from '../engine/parts';
import { populate } from '../engine/people/plan';
import { buildPlan } from '../engine/traffic/network/plan';
import { placesToPark } from '../engine/traffic/parked';
import { entriesOf } from '../engine/yards/entry';
import { onWay, type WayIn, waysIn } from '../engine/yards/plan';
import { asset, ground, outlines } from './read';

const height = ground();
const files = ['ground', 'buildings', 'props', 'streets', 'lines'].map((n) => [n, asset(n)]);
const baked = Object.fromEntries(files) as Baked;
const { list } = outlines();
openPassages(list);
const walls = new Walls(list);
const gates = waysIn(baked.buildings.arrays, height).filter((w) => w.depth === 1);
const cells = new Map<string, WayIn[]>();
const cell = (x: number, z: number) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;

beforeAll(() => {
	for (const w of gates)
		for (const i of [-20, 0, 20])
			for (const j of [-20, 0, 20]) {
				const key = cell(w.from[0] + i, w.from[1] + j);
				cells.set(key, [...(cells.get(key) ?? []), w]);
			}
});

/** The gateway before whose mouth a point lies, at most `deep` metres out on the street. */
const before = (x: number, z: number, deep: number) =>
	cells.get(cell(x, z))?.find((w) => {
		const [t, s] = onWay(w, x, z);
		return t > -deep && t < 0.5 && Math.abs(s) < w.wide / 2;
	});

test('no car is parked across a gateway', () => {
	const shut = (x: number, z: number, r: number) => walls.blocks(x, z, r);
	const entry = entriesOf(baked.buildings.arrays, 9);
	const cars = placesToPark(
		buildPlan(baked, height, shut),
		height,
		(x, z, r) => shut(x, z, r) || entry(x, z)
	);
	expect(cars.length).toBeGreaterThan(1500);
	const wrong = cars.filter((c) =>
		[-0.9, -0.45, 0, 0.45, 0.9].some((k) => before(c.x + c.fx * k * 2.2, c.z + c.fz * k * 2.2, 5))
	);
	expect(wrong.map((c) => `${c.x.toFixed(1)} ${c.z.toFixed(1)}`)).toEqual([]);
}, 120_000);

test('nothing people set out stands in a gateway, but what the map itself has there', () => {
	const { things } = populate({ baked, height, walls });
	const wrong = things.filter((t) => before(t.x, t.z, 2.5));
	expect(wrong.length).toBeLessThan(gates.length / 100);
	expect(wrong.filter((t) => /table|chair|stall|parasol|bench/.test(t.kind))).toEqual([]);
}, 120_000);
