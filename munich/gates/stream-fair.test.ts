// The Theresienwiese in a city that streams: field and hill all year, the Oktoberfest in autumn, its
// people, and the inside of the one tent somebody is about to enter. The fair comes and goes with
// the season while one stands there, one enters a tent, sits down and orders, gets on a ride, and
// nothing of it all is left when one has gone.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Mesh } from 'three';
import type { Offer } from '../engine/guest/offer';
import { hallToCity } from '../engine/wiesn/inside/plan';
import { party } from '../engine/wiesn/look/skin';
import { TENTS, toCity } from '../engine/wiesn/site';
import { stands } from '../engine/wiesn/stands';
import { tentSeats } from '../engine/wiesn/visit/benches';
import { beforeRide, beforeTent } from '../engine/wiesn/visit/spots';
import { tab } from '../engine/wiesn/visit/tab';
import type { World } from '../film/types';
import { AWAY, listed, NOON, openPage, type Page, type Spot, Town } from './stream-town';
import { visits } from './stream-visits';

const NAME = 'Theresienwiese';
const FAIR: World = { hour: 18, season: 'autumn', weather: 'clear' };
const NIGHT: World = { hour: 21, season: 'autumn', weather: 'rain' };
const TENT = TENTS[5]!;
let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

const inside = hallToCity(TENT, 0, -20) as Spot;
const street = toCity(0, 20) as Spot;

test('it comes, is no heavier than it said, and goes without a trace, three times', async () => {
	await visits(page, NAME, {
		// The clothes and what is carried in the tents stay in the page: the next visit finds them.
		leaves: { card: 1.3e6, page: 4.5e6 },
		// Rides, tents and a crowd are the most code of all places: the page's count is up by 15.4 MB,
		// and by 3.6 with the compiler off (stream-born.ts).
		code: 18e6,
		looks: [
			{ spot: street, world: FAIR, seconds: 4 },
			{ spot: inside, world: FAIR, seconds: 4 },
			{ spot: inside, world: NIGHT, seconds: 4 }
		],
		there: () => expect(stands.fair).toBe(true)
	});
	expect(stands.fair).toBe(false);
	expect(party.uInner.value.every(({ z }) => z === 0)).toBe(true);
}, 580_000);

test('a change of season brings the fair and takes it away while one stands there', async () => {
	const town = new Town(page, [listed(NAME)], { afar: true });
	const there = (name: string) => !!town.scene.getObjectByName(name);
	const small = () => (town.scene.getObjectByName('Oktoberfest from afar') as Mesh).visible;
	const now = () => [there(NAME), there('Oktoberfest'), stands.fair, small()];
	await town.looks(street, { world: NOON });
	expect(now()).toEqual([true, false, false, false]);
	await town.looks(street, { world: FAIR, seconds: 1 });
	expect(now()).toEqual([true, true, true, false]);
	await town.looks(street, { world: { ...NOON, season: 'winter' }, seconds: 1 });
	expect(now()).toEqual([true, false, false, false]);
	// From the other end of the town one sees that it is on.
	await town.looks(AWAY, { world: FAIR });
	expect(now()).toEqual([false, false, false, true]);
	town.stream.dispose();
}, 400_000);

test('one enters a tent, orders and drinks, and gets on a ride, after having come without a page', async () => {
	const town = new Town(page, [listed(NAME)], { afar: true });
	const { space } = town;
	const height = space.height;
	const [door, wheel] = [beforeTent({ x: 0, z: 0 }, height), beforeRide({ x: 0, z: 0 }, height)];
	await town.looks([door.x, door.z], { world: FAIR, seconds: 1 });
	const [x, z] = inside;
	await town.looks(inside, { world: FAIR, seconds: 1 });
	expect(town.scene.getObjectByName(`in the tent ${TENT.name}`)).toBeDefined();
	// Under its roof one is in a room, and a free bench takes one and brings a litre.
	const y = height(x, z);
	expect(space.floor(x, y + 0.5, z)).toBeCloseTo(y, 0);
	const { offer, hall } = tentSeats.seatsOf(TENT)[0]!;
	tentSeats.to(town.time, FAIR.hour);
	expect(offer.asks!(town.time)).toBe('order');
	offer.does!('order', town.time);
	expect(tab.cup?.hall).toBe(hall);
	town.time = tab.cup!.service.comes + 3;
	await town.looks(inside, { world: FAIR, only: 3 });
	expect(town.scene.getObjectByName('own litre')?.visible).toBe(true);
	expect(offer.asks!(town.time)).toMatch(/clink|drink/);
	await town.looks([wheel.x, wheel.z], { world: FAIR, seconds: 1 });
	const found: Offer[] = [];
	const { rides } = town.afar!;
	rides.to(town.time, FAIR.hour);
	expect(
		rides.near(town.time, wheel.x, height(wheel.x, wheel.z), wheel.z, 30, found)
	).toBeGreaterThan(0);
	await town.looks(AWAY, { world: FAIR });
	expect(rides.near(town.time, wheel.x, height(wheel.x, wheel.z), wheel.z, 30, found)).toBe(0);
	town.stream.dispose();
}, 580_000);
