// What stands for good for the places that come and go: small shapes that weigh next to nothing, for
// no landmark may be missing from afar and none may pop up in view.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Mesh } from 'three';
import { Afar } from '../engine/places/afar';
import { stadiumRooms } from '../engine/stadium/seam';
import { SETBACK, TENTS, toCity } from '../engine/wiesn/site';
import { arrays, AWAY, NOON, openPage, type Page, Town } from './stream-town';

let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

test('all of it together is lighter than half a megabyte', async () => {
	const [card, own] = [page.held(), arrays()];
	const town = new Town(page, [], { afar: true });
	await town.looks(AWAY, { world: { ...NOON, season: 'autumn', hour: 21 }, above: 90 });
	const [more, mine] = [page.held() - card, arrays() - own];
	console.log(
		`from afar: ${(more / 1e6).toFixed(2)} MB on the card, ${(mine / 1e6).toFixed(2)} of arrays`
	);
	expect(more).toBeLessThan(0.5e6);
	expect(mine).toBeLessThan(1.5e6);
	town.stream.dispose();
});

test('each shape stands where the real one stands, and is as high', () => {
	const afar = new Afar(page.kit);
	const box = (name: string) => {
		const it = afar.object.getObjectByName(`${name} from afar`) as Mesh;
		it.geometry.computeBoundingBox();
		return it.geometry.boundingBox!.clone().applyMatrix4(it.matrix);
	};
	const fair = box('Oktoberfest');
	for (const tent of TENTS) {
		const [x, z] = toCity(tent.side * (SETBACK + tent.deep / 2), tent.b);
		expect([tent.name, x > fair.min.x && x < fair.max.x, z > fair.min.z && z < fair.max.z]).toEqual(
			[tent.name, true, true]
		);
	}
	const land = page.kit.height(...toCity(0, 0));
	// The big wheel is fifty metres high and the tents about fifteen.
	expect(fair.max.y - land).toBeGreaterThan(45);
	expect(fair.max.y - land).toBeLessThan(90);
	expect(box('Hackerbrücke').max.y).toBeGreaterThan(box('Hackerbrücke').min.y + 6);
	afar.dispose();
});

test('the menu knows from the opening that there is a match and a fair to go to', () => {
	const afar = new Afar(page.kit);
	// ui/explore.ts asks for exactly these rooms before it offers one.
	expect(afar.stadium.indoors).toBe(stadiumRooms);
	expect(afar.rides.constructor.name).toBe('FairRides');
	afar.dispose();
});
