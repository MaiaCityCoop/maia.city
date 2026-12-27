// The end of a line under the ground: whoever still sits in the train is let out on the platform
// of its last stop, whatever seat they are in, and never carried off into the earth behind it.
import { describe, expect, test } from 'bun:test';
import type { Arrays } from '../city/pack';
import { airFor } from '../engine/air';
import { board, roomOf } from '../engine/guest/aboard';
import { Lines } from '../engine/guest/lines';
import type { Offer } from '../engine/guest/offer';
import { Trial } from '../engine/guest/trial';
import { newPose, newTrip, outward } from '../engine/move/ride';
import { Space } from '../engine/move/space';
import { DAY, sunAt } from '../engine/sun';
import { readWays, type UnderMeta } from '../engine/under/data';
import { Floors } from '../engine/under/floors';
import { Trains } from '../engine/under/trains';
import { TrainRides } from '../engine/under/trains/rides';
import { asset } from './read';

const ways = readWays(asset('under') as unknown as { meta: UnderMeta; arrays: Arrays });
const floors = new Floors(ways);
const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
const [pose, trip, at] = [newPose(), newTrip(), { x: 0, y: 0, z: 0 }];

/** A train that comes to its last stop within the next seconds, and when. */
function coming(offers: Lines): { ride: Offer; time: number } | null {
	const list: Offer[] = [];
	for (let time = 3000; time < 4200; time += 2) {
		offers.to(time, air.hour);
		for (let y = 0; y > -40; y -= 8) {
			const n = offers.near(time, 0, y, 0, 9000, list);
			for (const ride of list.slice(0, n)) {
				const left = ride.ends!(time);
				if (ride.kind === 'sbahn' && left > 30 && left < 60) return { ride, time };
			}
		}
	}
	return null;
}

describe('the last stop of a train', () => {
	const space = new Space(() => 0, [], undefined, []);
	space.rooms.push(floors);
	const lines = new Lines(new TrainRides(new Trains(ways), ways));
	const { ride, time } = coming(lines)!;
	const seats = ride.cabins[1]!.seats.map((_, i) => i);

	test.each([...seats.filter((i) => i % 9 === 0), -1])('lets out whoever is in seat %d', (seat) => {
		const town = { space, air, offers: [lines], yards: [] };
		ride.pose(time, 1, pose);
		outward(pose, 0, 1.7, 0, at);
		const go = new Trial(town, time, { ...at, yaw: 0 }, 1 / 20);
		const p = board(ride, 1, 0, go.t.m.cam, time);
		Object.assign(p, { climb: null, fresh: false, seat });
		if (seat !== -1) {
			const place = roomOf(p).seats[seat]!;
			Object.assign(p, { left: place.at[0], ahead: place.at[2] });
		} else Object.assign(p, { left: 0, ahead: roomOf(p).floor.back + 0.4 });
		go.t.on = p;
		expect(go.until(() => !go.t.on, 90)).toBe(true);
		ride.trip(go.time, trip);
		expect(trip.doors).toBeGreaterThan(0.5);
		const foot = go.seen.feet[0]!;
		const floor = floors.at(foot.x, foot.y + 1.6, foot.z);
		expect(ways.floors[floor]?.name).toBeDefined();
		expect(Math.abs(space.floor(foot.x, foot.y, foot.z) - foot.y)).toBeLessThan(0.05);
	});

	test('is reached as a guest: no other way in takes one along from farther off', () => {
		const rides = new TrainRides(new Trains(ways), ways);
		let old = 0;
		for (let far = 0.4; far < 4; far += 0.3) {
			const town = { space, air, offers: [lines], yards: [], rides: [rides] };
			const leaves = time + ride.ends!(time);
			for (const door of ride.cabins[1]!.doors) {
				ride.pose(leaves - 8, 1, pose);
				outward(pose, door.at[0] + door.side * far, door.at[1], door.at[2], at);
				const y = space.floor(at.x, at.y + 0.3, at.z);
				const go = new Trial(town, leaves - 8, { ...at, y, yaw: 0 }, 1 / 20);
				go.go(0.2).press().go(0.5);
				if (go.t.m.rider && !go.t.on) old++;
			}
		}
		expect(old).toBe(0);
	});
});
