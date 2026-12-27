// What a stranger found wrong inside tram, bus and S-Bahn: walls across the way through, rain in the
// room, a bus without a front, a station that burns out, a ride without an end.
import { describe, expect, test } from 'bun:test';
import { Vector3 } from 'three';
import type { Arrays } from '../city/pack';
import { BUS_CABIN, TRAM_CABINS } from '../engine/move/cabins';
import { newSlots, ownGlass, tellGlass } from '../engine/move/crew/beside';
import { newPose, newTrip, outward, type Pose, type Ride } from '../engine/move/ride';
import { planOf, roomOf } from '../engine/move/room';
import { AXLES } from '../engine/move/room/shell';
import { dryAt, noRoofs, roofOver } from '../engine/sky/roofs';
import { clear, glassOf } from '../engine/traffic/look/beside';
import { SIZE } from '../engine/traffic/sim/kinds';
import { readWays, type UnderMeta } from '../engine/under/data';
import { benchesOf } from '../engine/under/folk/mirrored';
import { Trains } from '../engine/under/trains';
import { TrainRides } from '../engine/under/trains/rides';
import { MAKES } from '../engine/under/trains/makes';
import { words } from '../ui/move/words';
import { asset } from './read';

const ways = readWays(asset('under') as unknown as { meta: UnderMeta; arrays: Arrays });
const trams = [TRAM_CABINS.head, TRAM_CABINS.power, TRAM_CABINS.middle, TRAM_CABINS.tail];
const posed = (more: Partial<Pose>): Pose => ({ ...newPose(), ...more });

describe('whoever rides', () => {
	test('sees through every body near them, and through no other tram', () => {
		const ride = { id: 'tram-7', kind: 'tram', cabins: trams } as unknown as Ride;
		const slots = newSlots();
		slots[1]!.ride = { ...ride, id: 'tram-9' } as Ride;
		ownGlass(slots, ride, (k) => k < 3);
		tellGlass(slots);
		for (const k of [0, 1, 2]) expect(clear.get(glassOf(false, 7, k))).toBe(1);
		expect(clear.size).toBe(3);
		ownGlass(slots, null, () => true);
		tellGlass(slots);
		expect(clear.size).toBe(0);
	});

	test('stays dry under the roof and nowhere else, whichever way the vehicle heads', () => {
		for (const turn of [0, 0.7, 2.4, 4.4]) {
			const p = posed({ x: 120, y: 3, z: -45, fx: Math.sin(turn), fz: Math.cos(turn) });
			noRoofs();
			for (const cabin of [BUS_CABIN, trams[0]!]) {
				noRoofs();
				roofOver(p, cabin);
				const { length, width, height } = cabin;
				const at = (l: number, u: number, a: number) => {
					const { x, y, z } = outward(p, l, u, a, new Vector3());
					return dryAt(x, y, z);
				};
				for (const l of [-1, 0, 1])
					for (const a of [-0.49, 0, 0.49])
						for (const u of [0.4, 1.6, height - 0.1]) expect(at(l, u, a * length)).toBe(true);
				expect(at(width / 2 + 0.05, 1.5, 0)).toBe(false);
				expect(at(0, height + 0.5, 0)).toBe(false);
				expect(at(0, 1.5, length / 2 + 0.6)).toBe(false);
			}
		}
		noRoofs();
		expect(dryAt(120, 4, -45)).toBe(false);
	});
});

describe('the bus', () => {
	const { body } = roomOf(BUS_CABIN);
	const at = body.getAttribute('position');
	const { up, front } = BUS_CABIN.floor;
	const nose = BUS_CABIN.length / 2;

	test('has black posts and a front before the way in, and a bench from wall to wall behind', () => {
		let [under, posts, bench] = [0, new Set<number>(), 0];
		const { back } = planOf(BUS_CABIN);
		for (let i = 0; i < at.count; i++) {
			const [x, y, z] = [at.getX(i), at.getY(i) - up, at.getZ(i)];
			if (z > nose - 0.3 && x < -1 && y < 0.72) under++;
			if (z > nose - 0.6 && Math.abs(x) > 1.05 && y > 1.8) posts.add(Math.sign(x));
			if (z < back + 0.7 && Math.abs(x) < 0.2 && y > 0.4 && y < 0.5) bench++;
		}
		expect(front).toBeLessThan(nose - 1);
		expect(under).toBeGreaterThan(3);
		expect([...posts].sort()).toEqual([-1, 1]);
		expect(bench).toBeGreaterThan(3);
	});

	test('keeps its wheels out of the room', () => {
		const { length, width, nose: axle, base, wheel } = SIZE.bus;
		const inner = width / 2 - 0.03 - 0.14;
		[length / 2 - axle, length / 2 - axle - base].forEach((z, i) => {
			const a = AXLES[i]!;
			expect(a.z).toBeCloseTo(z, 6);
			expect(a.half).toBeGreaterThan(wheel);
			expect(up + a.high).toBeGreaterThan(wheel * 2 + 0.02);
			expect(a.inner).toBeLessThan(inner);
		});
	});
});

describe('the train', () => {
	const trains = new Trains(ways);
	const rides = new TrainRides(trains, ways);
	const [trip, pose] = [newTrip(), newPose()];

	test('says at its last stop, and only there, how long one has to get off', () => {
		let ended = 0;
		const seen = new Map<string, { ride: Ride; left: number; doors: number }>();
		const found: Ride[] = [];
		for (let t = 3000; t < 3600; t += 1) {
			rides.to(t, 17);
			const here = new Map<string, Ride>();
			for (let y = 0; y > -40; y -= 8) {
				const n = rides.near(t, 0, y, 0, 9000, found);
				for (const ride of found.slice(0, n)) here.set(ride.id, ride);
			}
			for (const ride of here.values()) {
				const left = ride.ends!(t);
				ride.trip(t, trip);
				const before = seen.get(ride.id);
				seen.set(ride.id, { ride, left, doors: trip.doors });
				if (left === Infinity || !before || before.left === Infinity) continue;
				expect(before.left - left).toBeCloseTo(1, 3);
				// The doors are open when everybody has to get off.
				if (left > 0 && left < 4) expect(trip.doors).toBeGreaterThan(0.95);
				if (left > 0 && left <= 1) ended++;
				// It still stands in the tunnel for a while after that, and one may miss it.
				if (left > 0) expect(ride.pose(t, 0, pose)).toBe(true);
			}
		}
		expect(ended).toBeGreaterThan(5);
	});

	test('is told as the last one in words', () => {
		const told = { does: 'leave', kind: 'sbahn', line: 'S 8', to: '', stop: 'Isartor' };
		expect(words(told)).toBe('Get off at Isartor');
		expect(words({ ...told, last: true })).toBe('Last stop. Get off at Isartor');
	});

	test('mirrors the benches it has', () => {
		for (const look of ['s-head', 's-middle', 'u-head', 'u-middle'] as const) {
			const at = [...benchesOf(look)].filter((z) => z < 90);
			expect(at.length).toBeGreaterThan(5);
			for (const z of at) expect(Math.abs(z)).toBeLessThan(MAKES[look].long / 2);
		}
	});
});
