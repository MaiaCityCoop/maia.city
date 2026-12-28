// What one does at the lake and at the wave still works when both have come by themselves, after
// whoever walks was already there: a boat is taken and rowed, a board stands ready, and when the
// place goes nothing of it is offered any more.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { Group, Object3D } from 'three';
import { waveSites } from '../engine/eisbach/sites';
import { Guests } from '../engine/guest';
import { type Hire, hiring } from '../engine/guest/kinds/water/hire';
import { wet } from '../engine/guest/kinds/water/shore';
import { Trial } from '../engine/guest/trial';
import { groundAt, LEVEL } from '../engine/lake/place';
import { lakeSites } from '../engine/lake/sites';
import { joined } from '../engine/move/comings';
import { newMover } from '../engine/move/mover';
import type { Offers } from '../engine/move/offers';
import { newPose, outward } from '../engine/move/ride';
import { builders } from '../engine/stream/builders';
import { hire as helper } from '../engine/stream/helper';
import { onDisk } from '../film/weight/count';
import { AWAY, openPage, type Page, Town } from './stream-lake-town';

let page: Page;
beforeAll(async () => void (page = await openPage()), 120_000);
afterAll(() => page?.close());

/** Somebody on foot in a town in which nothing has come yet. */
function walker({ space, standing }: Pick<Town, 'space' | 'standing'>): Guests & { goes(): void } {
	const mover = newMover({ x: 0, z: 40, zoom: 0, yaw: 0, tilt: 0 });
	const guests = new Guests(mover, { space, air: () => ({}), rides: [], yards: [] } as never, {});
	const goes = joined(standing, standing.parts as Offers[], guests);
	return Object.assign(guests, { goes });
}
const offersOf = (guests: Guests) =>
	(guests as unknown as { town: { offers: readonly unknown[] } }).town.offers;

test('a boat is hired and rowed after the lake has come, and offered no more when it has gone', async () => {
	const town = new Town(
		page,
		lakeSites(onDisk().lake, hiring).filter(({ name }) => name === 'lake boats')
	);
	const guests = walker(town);
	const before = offersOf(guests).length;
	await town.looks([1630, -2545]);
	const hire = (guests as unknown as { hire: Hire }).hire;
	expect(offersOf(guests).length).toBe(before + hire.offers.length);
	const boat = hire.own.boats.find((b) => !hire.own.absent(b.berthNo))!;
	const [pose, at] = [newPose(), { x: 0, y: 0, z: 0 }];
	boat.pose(0, 0, pose);
	outward(pose, 0, 0.45, boat.berth.stern ? -2.95 : 2.7, at);
	at.y = Math.max(groundAt(at.x, at.z), LEVEL + 0.45);
	const yaw = boat.berth.yaw + (boat.berth.stern ? 0 : Math.PI);
	const { space } = town;
	const go = new Trial(
		{ space, air: () => ({}), offers: hire.offers, yards: [], wet } as never,
		0,
		{
			...at,
			yaw
		}
	);
	go.go(0.2).press().go(3.2);
	expect(go.t.on?.ride).toBe(boat);
	const from = { ...hire.boating.craft! };
	go.go(12, { ahead: 1 });
	const now = hire.boating.craft!;
	expect(Math.hypot(now.x - from.x, now.z - from.z)).toBeGreaterThan(5);
	expect(go.seen.wrong).toEqual([]);
	// The picture of the very boat one sits in goes with it.
	await town.picture();
	await town.looks(AWAY);
	expect(offersOf(guests).length).toBe(before);
	expect((guests as unknown as { hire?: Hire }).hire).toBeUndefined();
	town.dispose();
}, 240_000);

test('whoever stops walking gives the boats back, and the next one finds them there', () => {
	let thrown = 0;
	const hire = { object: new Object3D(), offers: [{}], dispose: () => thrown++ } as unknown as Hire;
	new Group().add(hire.object!);
	const lake = { joins: (guests: Guests) => guests.moors(hire) };
	const standing = { parts: [lake], comings: new Set() } as unknown as Town['standing'];
	const rooms: object[] = [];
	const space = {
		rooms,
		enter: (it: object) => rooms.push(it),
		leave: (it: object) => rooms.splice(rooms.indexOf(it), 1)
	} as unknown as Town['space'];
	for (let k = 0; k < 2; k++) {
		const guests = walker({ space, standing });
		expect([rooms.length, offersOf(guests).includes(hire.offers[0]!)]).toEqual([1, true]);
		guests.dispose();
		guests.goes();
		expect([
			rooms.length,
			standing.comings.size,
			offersOf(guests).includes(hire.offers[0]!)
		]).toEqual([0, 0, false]);
	}
	// They are the lake's, which goes on standing.
	expect(thrown).toBe(0);
});

test('the board at the wave is there for whoever walks as long as the wave is', async () => {
	const town = new Town(page, waveSites(helper(undefined, builders).ask.wave).slice(1));
	const guests = walker(town);
	const wave = () => (guests as unknown as { wave?: object }).wave;
	expect(wave()).toBeUndefined();
	await town.looks([905.5, -676]);
	expect(wave()).toBeDefined();
	await town.looks(AWAY);
	expect(wave()).toBeUndefined();
	town.dispose();
}, 240_000);
