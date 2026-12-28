// The walls that come tile by tile stop a body exactly as the whole map's do.
import { expect, test } from 'bun:test';
import { cutHouses } from '../bake/tiles/cut';
import { readTown } from '../bake/tiles/town';
import { readOutlines } from '../city/outlines';
import { pack, unpack } from '../city/pack';
import { openPassages, WAYS } from '../engine/landmarks/passages';
import { newTouch, solidsOf } from '../engine/move/solids';
import { REGISTER } from '../engine/solid/register';
import { type HouseMeta, readTile } from '../engine/stream/houses/data';
import { NearWalls, standingIn } from '../engine/stream/houses/solid';

const town = readTown();
const files = cutHouses(town);
const tiles = [...files].map(([id, { meta }]) => ({ id, box: meta.box, bytes: {} }));
const built = (id: string) => {
	const { arrays, meta } = files.get(id)!;
	return standingIn(readTile(unpack<HouseMeta>(pack(arrays, meta).buffer as ArrayBuffer)));
};
const whole = () => {
	const list = readOutlines(town.arrays);
	openPassages(list);
	const bodies = REGISTER.houses.solids({ list, height: town.height });
	return { bodies, solids: solidsOf(bodies) };
};
const breath = () => new Promise((done) => setTimeout(done));
/** Steps until every tile that was asked for is ready, and says how many it took. */
async function comes(near: NearWalls, x: number, z: number): Promise<number> {
	for (let k = 1; k < 1000; k++) {
		near.update(x, z);
		await breath();
		if (!near.waiting) return k;
	}
	throw new Error(`the walls at ${x}, ${z} never came`);
}

/** Places near a wall, most of them, for in the open nobody is asked anything. */
function* places(many: number) {
	let seed = 11;
	const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const { houses } = town;
	for (let k = 0; k < many; k++) {
		const ring = houses[Math.floor(next() * houses.length)]!.rings[0]!;
		const { ax, az } = ring[Math.floor(next() * ring.length)]!;
		yield [ax + (next() - 0.5) * 8, az + (next() - 0.5) * 8, next() * 30] as const;
	}
}

test('a tile stops whoever walks or flies where the whole map does', async () => {
	const { solids, bodies } = whole();
	const near = new NearWalls(tiles, async (id) => built(id));
	const [a, b] = [newTouch(), newTouch()];
	let hits = 0;
	const check = (x: number, z: number, up: number) => {
		const y = town.height(x, z);
		expect(near.stands(x, z, 0.35, y + 0.4, y + 1.8, b)).toBe(
			solids.stands(x, z, 0.35, y + 0.4, y + 1.8, a)
		);
		if (a.depth > 0) hits++;
		expect(b.depth).toBeCloseTo(a.depth, 5);
		expect(near.holds(x, y + up, z, 0.5, b)).toBe(solids.holds(x, y + up, z, 0.5, a));
		expect(b.depth).toBeCloseTo(a.depth, 5);
		expect(near.roof(x, z)).toBe(solids.roof(x, z));
	};
	const stand = (names: ReadonlySet<string>) => {
		near.given(names);
		bodies.forEach(({ until }, i) => {
			if (until && names.has(until.name)) solids.loose[i] = until.loose;
		});
	};
	// Those with a gate stand from the start: until then the tile keeps it shut, for the house that is
	// drawn there has none (gates/stream-early-walls.test.ts), and the whole map knows nothing of that.
	stand(new Set(Object.keys(WAYS)));
	const all = [...places(600)];
	for (const [x, z, up] of all) {
		await comes(near, x, z);
		expect(near.here(x, z)).toBe(true);
		check(x, z, up);
	}
	expect(hits).toBeGreaterThan(100);
	// Around each landmark too, now that its own shape has taken the outline's place.
	const names = new Set(bodies.flatMap(({ until }) => (until ? [until.name] : [])));
	expect(names.size).toBeGreaterThan(20);
	stand(names);
	for (const { until, ...body } of bodies) {
		if (!until || !('rings' in body)) continue;
		const [x, z] = body.rings[0]![0]!;
		await comes(near, x, z);
		check(x + 0.3, z + 0.2, 6);
	}
}, 200_000);

test('what is behind goes, and nobody walks into a tile that has not come', async () => {
	const waiting: (() => void)[] = [];
	const near = new NearWalls(
		tiles,
		(id) => new Promise((done) => waiting.push(() => done(built(id))))
	);
	near.update(0, 40);
	expect(near.free(0, 0, 40)).toBe(false);
	for (const come of waiting.splice(0)) come();
	await breath();
	// They have come, but not all of their walls are ready.
	near.update(0, 40);
	expect(near.free(0, 0, 40)).toBe(false);
	await comes(near, 0, 40);
	expect(near.free(0, 0, 40)).toBe(null);
	const before = near.size;
	near.update(2000, -2000);
	expect(near.size).toBe(0);
	near.update(0, 40);
	for (const come of waiting.splice(0)) come();
	// What was asked for at the other place comes too, and goes at once.
	await comes(near, 0, 40);
	expect(near.size).toBe(before);
}, 200_000);

test('after a jump the walls of the place one has left hold nobody up', async () => {
	const at = (x: number, z: number) => {
		const near = new NearWalls(tiles, async (id) => built(id));
		return { near, go: () => comes(near, x, z) };
	};
	// The old town is the densest place there is, the meadow in the north nearly empty.
	const [straight, after] = [at(560, -1100), at(560, -1100)];
	const steps = await straight.go();
	after.near.update(0, 40);
	await breath();
	after.near.update(0, 40);
	expect(await after.go()).toBeLessThanOrEqual(steps + 2);
	expect(after.near.size).toBe(straight.near.size);
}, 200_000);

test('the tile one stands in is ready before the others around it', async () => {
	const near = new NearWalls(tiles, async (id) => built(id));
	let [here, all] = [0, 0];
	for (let k = 1; !all; k++) {
		near.update(0, 40);
		await breath();
		if (!here && near.here(0, 40)) here = k;
		if (!near.waiting) all = k;
	}
	expect(here).toBeLessThan(all * 0.7);
}, 200_000);
