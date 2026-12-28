// The walks by the Isar in a phone's city come by themselves when somebody goes there and go again:
// the northern one stretch by stretch, what grows, stands and lies there around the eye.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { Scene } from 'three';
import { underWalk } from '../engine/isar/floor';
import { northSites } from '../engine/isar/north/sites';
import { stretchOf, STRETCHES, walkSeam, WHOLE } from '../engine/isar/north/plan';
import { southSites } from '../engine/isar/sites';
import { shoreNow } from '../engine/isar/shore';
import type { Parcel } from '../engine/parcel';
import { buildWater } from '../engine/water';
import { openPage, type Page, Town } from './stream-lake-town';
import { visits } from './stream-lake-visits';

let page: Page;
beforeAll(async () => {
	page = await openPage({ walk: true });
	walkSeam.uWalkThere.value = 0;
}, 180_000);
afterAll(() => {
	walkSeam.uWalkThere.value = 0;
	page?.close();
});
const sum = (list: readonly Parcel[]) => ({
	card: list.reduce((all, { weight }) => all + weight.card, 0),
	page: list.reduce((all, { weight }) => all + weight.page, 0)
});

test('the stretches lie end to end over the whole walk, each with a bit of its own', () => {
	const all = Array.from({ length: STRETCHES }, (_, k) => stretchOf(k));
	for (const [k, [north, south]] of all.entries()) {
		expect(south).toBeGreaterThan(north);
		if (k) expect(north).toBe(all[k - 1]![1]);
	}
	expect(WHOLE).toBe(2 ** STRETCHES - 1);
	const ground = northSites().filter(({ name }) => /north \d+$/.test(name));
	expect(ground.length).toBe(STRETCHES);
	for (const { there } of ground) there!(true);
	expect(walkSeam.uWalkThere.value).toBe(WHOLE);
	ground[3]!.there!(false);
	expect(walkSeam.uWalkThere.value).toBe(WHOLE - 2 ** 3);
	for (const { there } of ground) there!(false);
	expect(walkSeam.uWalkThere.value).toBe(0);
	for (const { weight } of [...northSites(), ...southSites()]) {
		expect(weight.card).toBeLessThanOrEqual(8e6);
		expect(weight.page).toBeLessThanOrEqual(5e6);
	}
});

test('of a walk in the north only the stretches around the eye stand', async () => {
	const town = new Town(page, northSites());
	await town.looks([1450, -300]);
	const bits = walkSeam.uWalkThere.value;
	const near = Array.from({ length: STRETCHES }, (_, k) => k).filter((k) => (bits >> k) & 1);
	expect(near.length).toBeGreaterThan(2);
	expect(near.length).toBeLessThan(6);
	const nearest = near.some((k) => {
		const [north, south] = stretchOf(k);
		return north <= -300 && south >= -300;
	});
	expect(nearest).toBe(true);
	town.dispose();
}, 240_000);

test('the northern walk comes and goes three times without a trace', async () => {
	const list = northSites();
	const others = list.filter(({ name }) => !/north \d+$/.test(name));
	const ground = list.find(({ name }) => /north \d+$/.test(name))!.weight;
	const { card, page: arrays } = sum(others);
	await visits(page, list, {
		most: { card: card + 5 * ground.card, page: arrays + 5 * ground.page },
		looks: [{ spot: [1480, -500] }, { spot: [1600, -1100] }, { spot: [1980, -1900] }]
	});
	expect(walkSeam.uWalkThere.value).toBe(0);
}, 600_000);

test('the southern walk waits for its river and then comes and goes as well', async () => {
	const { kit } = page;
	const list = southSites();
	const eye = { x: -619, y: 510, z: 1631, above: 1.7 } as never;
	expect(shoreNow()).toBeUndefined();
	expect(list.map(({ reach }) => reach(eye))).toEqual(list.map(() => 0));
	const water = buildWater({ ...kit, scene: new Scene() } as never);
	expect(shoreNow()).toBeDefined();
	// A phone keeps of the city's ground only what lies under this walk.
	const whole = kit.baked.ground.arrays;
	kit.baked.ground.arrays = underWalk(whole);
	const bytes = Object.values(kit.baked.ground.arrays).reduce((all, a) => all + a.byteLength, 0);
	expect(bytes).toBeLessThan(0.6e6);
	await visits(page, list, {
		most: sum(list),
		looks: [{ spot: [-619, 1631] }, { spot: [-382, 1448] }, { spot: [-862, 1811] }]
	});
	kit.baked.ground.arrays = whole;
	water.dispose();
}, 600_000);
