// What has to be true of the world under the streets: the tracks meet the mapped stations, no two
// tunnels cut each other, no train runs into another, doors open only at a platform, and the same
// second always gives the same trains.
import { describe, expect, test } from 'bun:test';
import { Vector3 } from 'three';
import { Rails } from '../bake/under/graph';
import { turnedAway, voids, wander } from '../bake/under/proof';
import { ROUTES } from '../bake/under/routes';
import { carsOf, poseCar } from '../engine/under/cars';
import { railOf, readWays, type UnderMeta } from '../engine/under/data';
import { spot } from '../engine/under/line';
import type { Pt } from '../city/geo';
import { within } from '../city/outlines';
import { EDGE, placeOf, PLACES, RISE } from '../engine/under/places';
import { Floors } from '../engine/under/floors';
import { Sight } from '../engine/under/sight';
import { roomFor } from '../engine/under/stations';
import { gridOf } from '../bake/rooms/points';
import type { LightMeta } from '../engine/rooms/store';
import { Trains } from '../engine/under/trains';
import { buildCarriage } from '../engine/under/trains/body';
import { MAKES } from '../engine/under/trains/makes';
import { TrainRides } from '../engine/under/trains/rides';
import { buildStretch, stretchesOf } from '../engine/under/tunnel';
import { newPose, newTrip, outward, type Ride } from '../engine/move/ride';
import type { Arrays } from '../city/pack';
import mapped from './rails.truth.json';
import { asset, ground } from './read';

const ways = readWays(asset('under') as unknown as { meta: UnderMeta; arrays: Arrays });
const height = ground();
const track = (name: string) => ways.tracks.find((t) => t.name === name)!;
const RUSH = 8;
/** x and z one after another, as bake/under/truth.ts wrote them from the map. */
const pairs = (lines: number[][]): Pt[][] =>
	lines.map((line) =>
		Array.from({ length: line.length / 2 }, (_, i): Pt => [line[2 * i]!, line[2 * i + 1]!])
	);

describe('tracks', () => {
	test('stay within a few metres of the mapped rails and stop where the map stops', () => {
		const rails = { u: new Rails(pairs(mapped.u)), s: new Rails(pairs(mapped.s)) };
		const at = spot();
		for (const { line, system, name } of ways.tracks) {
			let off = 0;
			for (let s = 0; s < line.length; s += 40) {
				const { x, z } = line.read(s, at);
				off = Math.max(off, rails[system].nearest([x, z]).off);
			}
			expect(off, name).toBeLessThan(4);
		}
		for (const { name, vias } of ROUTES)
			for (const { at: p } of vias) expect(track(name).line.nearest(...p).off).toBeLessThan(1.5);
	});

	test('lie as deep as the sources say, with slopes and bends a train can take', () => {
		const [a, b] = [spot(), spot()];
		for (const { line, system, stops, name } of ways.tracks) {
			for (const { station, at } of stops) {
				line.read(at, a);
				const depth = height(a.x, a.z) - a.y - RISE[system];
				const { depth: told, sure } = placeOf(station);
				const slack = sure === 'assumed' ? 2.5 : 1.6;
				expect(Math.abs(depth - told), `${name} ${station}`).toBeLessThan(slack);
			}
			for (let s = 20; s < line.length - 20; s += 4) {
				line.read(s - 8, a);
				line.read(s + 8, b);
				expect(Math.abs(a.dy), `${name} slope at ${s}`).toBeLessThan(system === 'u' ? 0.05 : 0.042);
				const turn = Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz));
				expect(16 / Math.max(turn, 1e-4), `${name} bend at ${s}`).toBeGreaterThan(200);
			}
		}
	});

	test('are as far from station to station as published for the S-Bahn', () => {
		const { stops } = track('s-east');
		const at = (s: string) => stops.find((h) => h.station === s)!.at;
		// Metres between stations as listed for the main line.
		expect(Math.abs(at('karlsplatz-s') - at('hauptbahnhof-s') - 476)).toBeLessThan(40);
		expect(Math.abs(at('marienplatz-s1') - at('karlsplatz-s') - 748)).toBeLessThan(40);
		expect(Math.abs(at('rosenheimer-platz') - at('isartor') - 939)).toBeLessThan(40);
	});

	// Past the last station a track only takes trains out of sight, and nobody can go there.
	test('no two tunnels cut each other from the first platform to the last', () => {
		const at = spot();
		for (const one of ways.tracks)
			for (const other of ways.tracks) {
				if (one.name >= other.name) continue;
				const [first, last] = [one.stops[0]!.at - 70, one.stops.at(-1)!.at + 70];
				for (let s = first; s < last; s += 8) {
					const { x, y, z } = one.line.read(s, at);
					const hit = other.line.nearest(x, z);
					// Beside each other in one tunnel is fine, and so are two lines on the same rails.
					if (hit.off > 2.9 || hit.at < 1 || hit.at > other.line.length - 1) continue;
					const over = Math.abs(other.line.read(hit.at, spot()).y - y);
					if (over < 0.4 && shared(one.name, other.name)) continue;
					expect(over, `${one.name} and ${other.name} at ${x | 0},${z | 0}`).toBeGreaterThan(5);
				}
			}
	});
});

/** Two lines on the same rails, one way: U1 and U2, U4 and U5. */
const shared = (a: string, b: string) => {
	const [[one, way], [two, other]] = [a.split('-'), b.split('-')];
	return way === other && ['u17 u28', 'u4 u45'].includes([one, two].sort().join(' '));
};

describe('faces', () => {
	// Light falls on the front. A tunnel wound the wrong way round once stayed black.
	test('of tunnels and carriages are lit on the side one sees', () => {
		for (const part of stretchesOf(ways).slice(2, 5)) {
			const work = buildStretch(ways, part, 24);
			let step = work.next();
			while (!step.done) step = work.next();
			expect(turnedAway(step.value)).toBeLessThan(0.001);
		}
		for (const make of Object.values(MAKES))
			expect(turnedAway(buildCarriage(make).body)).toBeLessThan(0.001);
	});
});

describe('trains', () => {
	const trains = new Trains(ways);

	test('are the same at the same second, whatever was asked in between', () => {
		const copy = () => JSON.stringify(trains.list.slice(0, trains.count));
		trains.to(1234.5, RUSH);
		const first = copy();
		trains.to(77, 14);
		expect(copy()).not.toBe(first);
		trains.to(1234.5, RUSH);
		expect(copy()).toBe(first);
	});

	// Seven lines share the tunnel. The timetable spaces them unevenly, and the S8 runs all night.
	test('run as the timetable says: some thirty an hour in the rush, only the S8 at night', () => {
		const at: number[] = [];
		for (let t = 0; t < 3600; ) {
			const next = trains.next('s-east', 'marienplatz-s1', t, RUSH);
			at.push(next);
			t = next + 1;
		}
		const i = ways.tracks.findIndex((t) => t.name === 's-east');
		expect(Math.abs(at.length - ways.timetables[i]!.hours[RUSH]!.length)).toBeLessThan(2);
		expect(at.length).toBeGreaterThan(24);
		for (let k = 1; k < at.length; k++) expect(at[k]! - at[k - 1]!).toBeGreaterThan(105);
		const night = trains.to(500, 2.5);
		for (const { line } of night.list.slice(0, night.count)) expect(line).toBe('S8');
		expect(trains.to(500, 12).count).toBeGreaterThan(10);
	});

	test('never pass through one another', () => {
		const [p, q] = [newPose(), newPose()];
		for (let t = 0; t < 1200; t += 7.3) {
			trains.to(t, RUSH);
			const now = trains.list.slice(0, trains.count);
			now.forEach((one, i) => {
				for (const other of now.slice(i + 1)) {
					const [a, b] = [ways.tracks[one.track]!, ways.tracks[other.track]!];
					if (a === b)
						expect(Math.abs(one.at - other.at)).toBeGreaterThan((one.long + other.long) / 2 + 60);
					else if (shared(a.name, b.name))
						for (const ca of carsOf(one.long))
							for (const cb of carsOf(other.long)) {
								poseCar(a.line, one.at, ca, p);
								poseCar(b.line, other.at, cb, q);
								const apart = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
								expect(apart, `${a.name} ${b.name} at ${t}`).toBeGreaterThan(19);
							}
				}
			});
		}
	});
});

describe('trains at a platform', () => {
	const trains = new Trains(ways);

	test('open their doors only while they stand, on a side with a platform at the right height', () => {
		const at = spot();
		let opened = 0;
		for (let t = 0; t < 1200; t += 0.9) {
			trains.to(t, RUSH);
			for (let i = 0; i < trains.count; i++) {
				const { left, right, speed, track: k, at: s, halt } = trains.list[i]!;
				if (left + right === 0) continue;
				opened++;
				expect(speed).toBeLessThan(0.001);
				const { line, stops, system } = ways.tracks[k]!;
				const hall = ways.halls.find((h) => h.place === stops[halt]!.station)!;
				const rail = railOf(ways, ways.tracks[k]!, stops[halt]!.station)!;
				expect(Math.abs(rail.at - s)).toBeLessThan(0.05);
				if (left) expect(rail.left).toBe(true);
				if (right) expect(rail.right).toBe(true);
				line.read(s, at);
				expect(Math.abs(hall.y - at.y - RISE[system])).toBeLessThan(0.1);
			}
		}
		expect(opened).toBeGreaterThan(100);
	});

	test('pull away and brake so that one can stand in them', () => {
		for (const { motion } of trains.runs) {
			let before = motion.fast(0);
			let rate = 0;
			for (let t = 0.25; t < motion.lasts; t += 0.25) {
				const now = motion.fast(t);
				const next = (now - before) / 0.25;
				expect(Math.abs(next)).toBeLessThan(1.35);
				if (t > 1 && t < motion.lasts - 1) expect(Math.abs(next - rate) / 0.25).toBeLessThan(2);
				[before, rate] = [now, next];
			}
		}
	});
});

describe('stations', () => {
	test('every station has platforms beside every track that stops there', () => {
		expect(ways.halls.length).toBe(PLACES.length);
		const at = spot();
		for (const hall of ways.halls) {
			expect(hall.platforms.length, hall.place).toBeGreaterThan(0);
			for (const rail of hall.rails) {
				expect(rail.left || rail.right, `${hall.place} ${rail.track}`).toBe(true);
				// The edge a passenger steps over: as far from the rails as a train needs, no more.
				const { line } = track(rail.track);
				const edges = hall.platforms
					.flatMap((p) => p.ring)
					.map(([x, z]) => line.nearest(x, z))
					.filter((h) => Math.abs(h.at - rail.at) < 40 && h.off < 2.5);
				for (const { off } of edges)
					expect(Math.abs(off - EDGE[hall.system]), hall.place).toBeLessThan(0.06);
				line.read(rail.at, at);
			}
		}
	});

	test('a platform follows its track without a gap, bends included', () => {
		const at = spot();
		for (const hall of ways.halls)
			for (const { track: name, from, to, left, right } of hall.rails)
				for (const side of [left && -1, right && 1]) {
					if (!side) continue;
					const edge = EDGE[hall.system];
					let [bad, all] = [0, 0];
					// The outer platforms for getting off end some twenty-five metres before the train does.
					for (let s = from + 27; s < to - 27; s += 1.5) {
						const { x, z, dx, dz } = track(name).line.read(s, at);
						const stands = (off: number) => {
							const k = (side * off) / Math.hypot(dx, dz);
							return hall.platforms.some((p) => within(p.ring, x - dz * k, z + dx * k));
						};
						all++;
						if (stands(edge - 0.06) || !stands(edge + 0.06)) bad++;
					}
					expect(bad / Math.max(all, 1), `${hall.place} ${name}`).toBeLessThan(0.02);
				}
	});

	test('every way in leads from the pavement down to a floor', () => {
		for (const { entrances, flights, wells, folder } of ways.plans) {
			expect(entrances.length, folder).toBeGreaterThan(3);
			for (const { y, top, well } of entrances) {
				expect(Math.abs(y - height(...top)), folder).toBeLessThan(0.5);
				for (const i of wells[well]!.flights) expect(flights[i]!.low[1]).toBeLessThan(y - 2.5);
			}
			for (const { low, high } of flights) {
				const run = Math.hypot(high[0] - low[0], high[2] - low[2]);
				// Nothing is steeper than an escalator: thirty degrees.
				expect((high[1] - low[1]) / run, folder).toBeLessThan(0.6);
			}
		}
	});
});

describe('halls', () => {
	test('one never looks through the stairs into the earth', () => {
		for (const floor of ways.floors.filter((f) => f.folder))
			expect(voids(floor, ways), floor.name).toBe(0);
	}, 120_000);

	test('every floor has its baked light, and the light fits the floor', () => {
		for (const floor of ways.floors.filter((f) => f.folder)) {
			const { meta } = asset(`under-${floor.name}`) as unknown as { meta: LightMeta };
			const grid = gridOf(roomFor(floor, ways));
			expect(meta.room).toBe(floor.name);
			expect(meta.size).toEqual(grid.size);
			grid.min.forEach((v, i) => expect(meta.min[i]).toBeCloseTo(v, 3));
			// As bright as a real platform or passage: some fifty to three hundred lux.
			const lux = meta.sets.find((s) => s.name === 'candles')!.key * Math.PI;
			expect(lux, floor.name).toBeGreaterThan(45);
			expect(lux, floor.name).toBeLessThan(320);
		}
	});
});

describe('on foot', () => {
	const floors = new Floors(ways);

	test('one gets from the street to every platform of every station', () => {
		for (const { folder, entrances, wells, flights } of ways.plans) {
			const own = ways.halls.filter((h) => placeOf(h.place).folder === folder);
			const wanted = new Set(
				own.flatMap((h) => h.platforms.map((_, i): string => `${h.place} ${i}`))
			);
			const from = entrances.flatMap(({ well, down, y }) =>
				wells[well]!.flights.map((i): [number, number, number] => {
					const [x, , z] = flights[i]!.high;
					const [a, b] = [x + down[0] * 0.3, z + down[1] * 0.3];
					return [a, floors.floor(a, y + 0.3, b) ?? -99, b];
				})
			);
			wander(floors, from, wanted, (x, y, z) => {
				const hall = own.find((h) => Math.abs(h.y - y) < 0.1);
				const i = hall?.platforms.findIndex((p) => within(p.ring, x, z)) ?? -1;
				return i < 0 ? '' : `${hall!.place} ${i}`;
			});
			expect([...wanted], folder).toEqual([]);
		}
	}, 120_000);

	test('nobody steps off the platform onto the rails, and every stair moves its own way', () => {
		const at = spot();
		for (const { rails, y } of ways.halls)
			for (const { track: name, at: middle } of rails) {
				const { x, z } = track(name).line.read(middle, at);
				expect(floors.free(x, y, z), name).toBe(false);
			}
		const carried = { x: 0, z: 0 };
		for (const { flights } of ways.plans)
			for (const { kind, low, high } of flights) {
				const [dx, dz] = [high[0] - low[0], high[2] - low[2]];
				const middle = [0, 1, 2].map((k) => (low[k]! + high[k]!) / 2) as [number, number, number];
				carried.x = carried.z = 0;
				floors.carry(...middle, carried);
				const way = Math.round((carried.x * dx + carried.z * dz) * 100);
				expect(kind === 'stairs' ? way === 0 : kind === 'up' ? way > 0 : way < 0).toBe(true);
			}
	});
});

describe('rooms and rides', () => {
	test('the eye gets used to the dark between stations, and to the light of a carriage', () => {
		const trains = new Trains(ways);
		const rides = new TrainRides(trains, ways);
		const sight = new Sight(ways, rides);
		const time = trains.next('u36-south', 'marienplatz-u', 3000, RUSH) + 55;
		rides.to(time, RUSH);
		const line = trains.runs.findIndex((r) => r.track.name === 'u36-south');
		const { rails } = ways.halls.find((h) => h.place === 'marienplatz-u')!;
		const { to } = rails.find((r) => r.track === 'u36-south')!;
		const own = trains.list
			.slice(0, trains.count)
			.filter((t) => t.track === line && t.at > to)
			.sort((a, b) => a.at - b.at)[0]!;
		const pose = newPose();
		poseCar(ways.tracks[line]!.line, own.at, carsOf(own.long)[2]!, pose);
		const eye = outward(pose, 0.9, 2.2, 1, new Vector3()) as Vector3;
		expect(sight.used(eye, time)).toBeGreaterThan(40);
		// Two hundred metres ahead of the train there is nothing but the tunnel's lamps.
		const { x, y, z } = ways.tracks[line]!.line.read(to + 300, spot());
		expect(sight.used(eye.set(x, y + 2, z), time - 55)).toBeLessThan(2);
	});

	test('every floor of the five stations is a room its builder can start from', () => {
		const own = ways.floors.filter((f) => f.folder);
		expect(new Set(own.map((f) => f.folder)).size).toBe(5);
		for (const floor of own) {
			const room = roomFor(floor, ways);
			expect(room.name as string).toBe(floor.name);
			expect(room.lamps.length, floor.name).toBeGreaterThan(3);
			expect(room.place.rise).toBe(floor.y);
		}
	});

	test('a train is a ride whose open doors meet the platform', () => {
		const trains = new Trains(ways);
		const rides = new TrainRides(trains, ways);
		const list: Ride[] = [];
		const [pose, trip, sill] = [newPose(), newTrip(), { x: 0, y: 0, z: 0 }];
		const hall = ways.halls.find((h) => h.place === 'odeonsplatz-u45')!;
		const [first] = hall.rails;
		const time = trains.next(first!.track, hall.place, 3000, RUSH) + 12;
		rides.to(time, RUSH);
		const { x, y, z } = track(first!.track).line.read(first!.at, spot());
		expect(rides.near(time, x, y, z, 5, list)).toBeGreaterThan(0);
		const ride = list[0]!;
		ride.trip(time, trip);
		expect([trip.stop, trip.speed]).toEqual(['Odeonsplatz', 0]);
		expect(trip.doors).toBeGreaterThan(0.9);
		ride.cabins.forEach((cabin, i) => {
			expect(ride.pose(time, i, pose)).toBe(true);
			for (const door of cabin.doors) {
				if (door.side !== trip.side) continue;
				outward(pose, ...door.at, sill);
				expect(Math.abs(sill.y - hall.y)).toBeLessThan(0.08);
				// One step further, somebody stands on the platform.
				outward(pose, door.at[0] + door.side * 0.5, 1, door.at[2], sill);
				expect(hall.platforms.some((p) => within(p.ring, sill.x, sill.z))).toBe(true);
			}
		});
	});
});
