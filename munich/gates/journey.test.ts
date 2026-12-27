// The whole of it, as a stranger plays it: down from the sky, on foot along streets and rivers, by
// tram, by bicycle and by boat, and off again each time. No picture is needed for any of it.
import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Vector3 } from 'three';
import { toLocal } from '../city/geo';
import { Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { onWheels } from '../engine/guest/body/watch';
import { Crossing } from '../engine/guest/crossing';
import { type City, spotFor, WISHES } from '../engine/guest/spots';
import { opened, Strays } from '../engine/guest/streets';
import { clearance, overPier } from '../engine/guest/kinds/water/shore';
import { Waters } from '../engine/guest/swim/waters';
import { type Parts, wholeOf } from '../engine/guest/whole';
import { isWater } from '../engine/lake/place';
import { openPassages } from '../engine/landmarks/passages';
import { inRiver } from '../engine/move/river';
import { newPose } from '../engine/move/ride';
import { standsOf } from '../engine/move/stands';
import { block, lanesOf } from '../engine/move/street';
import { yardOf } from '../engine/move/yard';
import type { Baked } from '../engine/parts';
import { Surfing } from '../engine/play/surf/ride/surfing';
import { DECKS } from '../engine/riverside/decks';
import { DAY, sunAt } from '../engine/sun';
import { buildPlan } from '../engine/traffic/network/plan';
import { placesToPark } from '../engine/traffic/parked';
import { VEHICLES } from '../engine/traffic/sim/state';
import { World } from '../engine/traffic/sim/world';
import { readWays } from '../engine/under/data';
import { answers } from '../engine/water/answer';
import type { WaterMeta } from '../engine/water/file';
import { Sheet } from '../engine/water/sheet';
import { answer } from '../engine/water/surface';
import { calm } from '../engine/water/tide';
import { Wakes } from '../engine/water/wakes';
import { words } from '../ui/move/words';
import { asset, ground, outlines } from './read';

const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
/** After this second whoever is in the road no longer changes what a film remembers. */
const START = 1200;

let parts: Parts;
let whole: ReturnType<typeof wholeOf>;
let city: City;

/** The city as somebody finds it who opens the page: nothing has gone before. */
function opens(): void {
	whole = wholeOf(parts);
	const { town, world, lifts, hire, trains } = whole;
	const stands = standsOf(town.space, parts.baked);
	const yard = yardOf(stands, () => {});
	town.yards = [yard];
	const racks = { yard, count: stands.length };
	const waters = new Waters(town.space, null);
	city = { town, world, lifts, hire, trains, racks, waters, surfing: new Surfing() };
	world.to(START, 12);
}

beforeAll(() => {
	const height = ground();
	const water = asset<WaterMeta>('water');
	answer(answers(new Sheet(water.meta, water.arrays, height), calm(), new Wakes()));
	const { list } = outlines();
	openPassages(list);
	const walls = new Walls(list);
	const blocked = (x: number, z: number, r: number) => walls.blocks(x, z, r);
	const names = ['ground', 'buildings', 'props', 'streets', 'lines'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	const plan = buildPlan(baked, height, blocked);
	const parked = placesToPark(plan, height, blocked);
	const ways = readWays(asset('under') as never);
	parts = { plan, parked, walls, height, baked, ways, air };
	opens();
}, 120_000);

describe('the traffic, open to whoever walks', () => {
	test('stops for somebody in the road, and films nothing of it', () => {
		const world = opened(new World(whole.world.plan));
		world.to(60, 12);
		const { plan, now } = world;
		const lanes = lanesOf(world);
		// In front of the fastest car that has fifty metres ahead of it.
		const ahead = (i: number) => plan.paths.length[now.path[i]!]! - now.s[i]!;
		const car = Array.from({ length: 200 }, (_, i) => i)
			.filter((i) => now.path[i]! >= 0 && now.path[i]! < plan.lanes && ahead(i) > 60)
			.sort((a, b) => now.v[b]! - now.v[a]!)[0]!;
		const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
		plan.paths.at(now.path[car]!, now.s[car]! + 50, spot);
		const who = { x: spot.x, z: spot.z, fx: 1, fz: 0, v: 0, half: 0.3, wide: 0.3 };
		world.guest = (bars) => block(lanes, who, bars, plan.rails);
		const path = now.path[car]!;
		const at = now.s[car]! + 50;
		world.to(80, 12);
		expect(now.path[car]).toBe(path);
		expect(now.s[car]!).toBeLessThan(at);
		expect(now.v[car]!).toBeLessThan(0.2);
		// A film that comes to the same second later sees nobody in the road.
		world.guest = null;
		const plain = new World(plan);
		plain.to(80, 12);
		world.to(70, 12);
		world.to(80, 12);
		expect([...now.s]).toEqual([...plain.now.s]);
	});

	test('draws a car that gives a lift where it is, and not where it would have been', () => {
		const world = opened(new World(whole.world.plan));
		world.to(60, 12);
		const [away, elsewhere] = [5, 9];
		const path = [...world.now.path];
		const pose = { ...newPose(), x: 7, y: 1, z: -3 };
		const drawn: number[] = [];
		world.cast = {
			away: (i) => i === away || i === elsewhere,
			drawn: (i) => (i === away ? { pose, v: 5, a: 0, run: 9, on: 0 } : null)
		};
		const fleet = {
			show: () => true,
			place: (id: number, p: { x: number }) => void drawn.push(id, p.x),
			drive() {}
		};
		const strays = new Strays(world, fleet, (i) => i + 100);
		strays.hide();
		const gone = path.map((_, i) => i).filter((i) => i < VEHICLES && world.now.path[i] !== path[i]);
		expect(gone).toEqual([away, elsewhere].filter((i) => path[i] !== -1));
		strays.draw({ put() {} }, false);
		expect([...world.now.path]).toEqual(path);
		expect(drawn).toEqual([away + 100, 7]);
	});
});

describe('the rivers', () => {
	/** The second the city has come to. One walks after the other: to put the clock back for each of
	 * them would mean driving all the traffic of the first twenty minutes once more. */
	let now = START;

	test('take nobody in, and every bridge carries one across', () => {
		const { town } = whole;
		const { space } = town;
		for (const { name, from, to } of DECKS) {
			if (name === 'Wehrsteg') continue;
			const go = new Crossing(whole, now, { x: from[0], y: 0, z: from[1], yaw: 0 }).go;
			const w = go.t.m.walker;
			w.y = w.soft = space.floor(from[0], space.height(...from), from[1]);
			const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
			const yaw = Math.atan2(to[0] - from[0], -(to[1] - from[1]));
			w.yaw = yaw;
			let low = 0;
			go.until(
				() => {
					low = Math.max(low, space.height(w.x, w.z) - w.y);
					return Math.hypot(w.x - from[0], w.z - from[1]) > long - 1;
				},
				long / 4 + 8,
				{ ahead: 1, fast: 1 }
			);
			now = go.time;
			expect([name, Math.hypot(w.x - to[0], w.z - to[1]) < 6, low < 0.6]).toEqual([
				name,
				true,
				true
			]);
		}
	});

	/** Where the left bank of the Isar is on a line from west to east, six metres from the water. */
	function bank(z: number): { x: number; z: number } {
		let x = 0;
		while (!(inRiver(x, z) && inRiver(x + 10, z))) x++;
		return { x: x - 6, z };
	}

	// Forty places on that bank from the Corneliusbrücke down to Lehel, in four parts: the whole
	// traffic drives along, and forty runs in one go take minutes.
	for (const part of [0, 1, 2, 3])
		test(`stop whoever runs at them from any side, ${part + 1} of 4`, () => {
			const { town } = whole;
			const { space } = town;
			let [ran, met] = [0, 0];
			for (let k = part * 10; k < part * 10 + 10; k++) {
				const { x, z } = bank(940 - k * 24);
				const y = space.height(x, z);
				// Whoever passed before is gone by now.
				space.crowded = 0;
				if (!space.free(x, y, z, 0.3, 1.8)) continue;
				ran++;
				// The water lies in the east: at it slantwise from the south, straight, and from the north.
				const yaw = Math.PI / 2 + ((k % 10) - 4.5) * 0.25;
				const go = new Crossing(whole, now, { x, y, z, yaw }).go;
				const w = go.t.m.walker;
				let came = false;
				go.until(
					() => {
						came ||= inRiver(w.x + Math.sin(w.yaw), w.z - Math.cos(w.yaw));
						return inRiver(w.x, w.z);
					},
					25,
					{ ahead: 1, fast: 1, turn: 0.004 }
				);
				now = go.time;
				expect([k, inRiver(w.x, w.z)]).toEqual([k, false]);
				if (came) met++;
			}
			expect(ran).toBeGreaterThan(5);
			// And most of them really came to the edge of the water.
			expect(met).toBeGreaterThan(5);
		});
});

test('both hands are on the bars or the wheel of whatever one drives oneself', () => {
	for (const kind of ['bike', 'cargo', 'motorcycle', 'compact', 'bus'] as const) {
		const watch = onWheels(kind);
		expect([kind, watch.go.t.m.way]).toEqual([kind, 'wheel']);
		for (const side of [0, 1] as const) {
			const { does, at, thick } = watch.own.doing.hands[side];
			const off = watch.held(side, thick, new Vector3()).distanceTo(new Vector3(...at));
			expect([kind, side, does, off < 0.05]).toEqual([kind, side, 'hold', true]);
		}
	}
});

/** Where the page's own buttons lead, and where it opens. */
const PLACES: Record<string, { x: number; z: number }> = { start: { x: 0, z: 40 } };
for (const [name, lon, lat] of [
	['Marienplatz', 11.57545, 48.13722],
	['Odeonsplatz', 11.5776, 48.1424],
	['Karlsplatz', 11.5659, 48.139],
	['Sendlinger Tor', 11.5677, 48.1341],
	['Isartor', 11.5822, 48.1351],
	['Viktualienmarkt', 11.5763, 48.1352]
] as const) {
	const [x, z] = toLocal(lon, lat);
	PLACES[name] = { x, z };
}

describe('a stranger in the city', () => {
	beforeEach(opens);

	/** What the one line on the screen says at each of the places, sooner or later. */
	const OFFERS = {
		...{ tram: 'board', bus: 'board', train: 'board', lift: 'hail', bicycle: 'cycle' },
		...{ boat: 'board' }
	} as const;

	test('finds something to ride within a minute wherever they ask to be taken', () => {
		for (const wish of WISHES) {
			const spot = spotFor(wish, city, { x: 0, z: 40 }, START);
			expect([wish, spot !== null]).toEqual([wish, true]);
			// Into a yard one walks: gates/yards-life.test.ts does.
			if (wish === 'wave' || wish === 'yard') continue;
			// Into the football ground too: gates/stadium-visit.test.ts does.
			if (wish === 'match') continue;
			// And into a tent, and onto every ride of the fair: gates/wiesn-visit.test.ts.
			if (wish === 'tent' || wish === 'fair') continue;
			// And into the river: gates/swim-ways.test.ts does that.
			if (wish === 'swim') continue;
			const trip = new Crossing(whole, START, spot!);
			const says = () => trip.go.t.say.does || trip.go.t.m.hint.does;
			const most = ['tram', 'bus', 'train'].includes(wish) ? 150 : 1;
			expect([wish, trip.until(() => says() === OFFERS[wish], most)]).toEqual([wish, true]);
		}
	}, 120_000);

	test('walks, takes a tram, gets off, rides a bicycle, rows a boat and lands', () => {
		const from = spotFor('tram', city, { x: 0, z: 40 }, START)!;
		const trip = new Crossing(whole, START, from);
		byTram(trip, from);
		byBicycle(trip);
		byBoat(trip);
		expect(trip.cuts).toEqual([]);
	}, 120_000);
});

describe('from every part of the city', () => {
	beforeEach(opens);

	test('is on the way with a bicycle at once, from every part of the city', () => {
		for (const [name, at] of Object.entries(PLACES)) {
			const trip = new Crossing(whole, START, spotFor('bicycle', city, at, START)!);
			const { m } = trip.go.t;
			trip.until(() => false, 1);
			trip.step({ act: true });
			const { x, z } = m.wheels!;
			trip.until(
				() => false,
				6,
				() => ({ ahead: 1 })
			);
			const far = Math.hypot(m.wheels!.x - x, m.wheels!.z - z);
			expect([name, far > 8, m.wheels!.v > 1.5]).toEqual([name, true, true]);
			// The line says how one gets off, and it is no car.
			expect(words(m.hint)).toBe('Brake to get off');
			trip.until(
				() => Math.abs(m.wheels!.v) < 0.5,
				8,
				() => ({ hold: true })
			);
			trip.step();
			expect(words(m.hint)).toBe('Get off');
		}
	}, 60_000);

	test('stands right before the door of a train that opens soon', () => {
		for (const [name, at] of Object.entries(PLACES)) {
			opens();
			const trip = new Crossing(whole, START, spotFor('train', city, at, START)!);
			const { say } = trip.go.t;
			expect([name, trip.until(() => say.does === 'board', 60)]).toEqual([name, true]);
		}
	}, 120_000);

	test('gets a car or a taxi within 45 seconds, and out of it within 20', () => {
		let slow = 0;
		for (const [name, at] of Object.entries(PLACES)) {
			opens();
			whole.lifts.cars = true;
			const trip = new Crossing(whole, START, spotFor('lift', city, at, START)!);
			const { t } = trip.go;
			trip.until(() => false, 3);
			expect([name, trip.does('hail', 1)]).toEqual([name, true]);
			expect([name, trip.does('board', 45)]).toEqual([name, true]);
			expect(['car', 'taxi', 'van']).toContain(t.on!.ride.sign ?? t.on!.ride.kind);
			expect([name, trip.until(() => t.say.does === 'stop', 60)]).toEqual([name, true]);
			trip.until(() => false, 15);
			trip.step({ act: true });
			const asked = trip.go.time;
			expect([name, trip.until(() => t.say.does === 'leave' || !t.on, 60)]).toEqual([name, true]);
			if (trip.go.time - asked > 20) slow++;
		}
		expect(slow).toBeLessThanOrEqual(1);
	}, 240_000);
});

/** To the next stop, with a seat at the window. */
function byTram(trip: Crossing, from: { x: number; z: number }): void {
	const { t } = trip.go;
	expect(trip.does('board', 150)).toBe(true);
	expect(trip.does('sit', 8)).toBe(true);
	expect(trip.until(() => !t.on!.fresh, 90)).toBe(true);
	expect(trip.does('leave', 300)).toBe(true);
	expect(trip.until(() => !t.on, 8)).toBe(true);
	// Whoever gets out stands there as a new walker; the one from before has stayed at the stop.
	const { walker: w } = t.m;
	expect(Math.hypot(w.x - from.x, w.z - from.z)).toBeGreaterThan(150);
	expect(whole.town.space.free(w.x, w.y, w.z, 0.25, 1.8)).toBe(true);
}

/** Over the roofs to a bicycle, and some way with it. */
function byBicycle(trip: Crossing): void {
	const { m } = trip.go.t;
	const rack = spotFor('bicycle', city, m.walker, trip.go.time)!;
	expect(trip.fly(rack)).toBe(true);
	trip.walk(rack, 0.3, 6);
	expect(m.hint.does).toBe('cycle');
	trip.step({ act: true });
	expect(m.way).toBe('wheel');
	const { x, z } = m.wheels!;
	const rides = () => ({ ahead: 1, side: 0.25 });
	trip.until(() => false, 9, rides);
	expect(Math.hypot(m.wheels!.x - x, m.wheels!.z - z)).toBeGreaterThan(4);
	const brakes = () => ({ hold: true });
	trip.until(() => Math.abs(m.wheels!.v) < 0.1, 12, brakes);
	trip.step({ act: true });
	expect(m.way).toBe('foot');
	trip.until(() => false, 2);
}

/** To the lake, into a rowing boat, out on the water and back to dry ground. */
function byBoat(trip: Crossing): void {
	const { t } = trip.go;
	const { m } = t;
	const pier = spotFor('boat', city, m.walker, trip.go.time)!;
	const [land, ...planks] = overPier(pier.x, pier.z);
	expect(trip.fly(land!)).toBe(true);
	for (const plank of planks) expect(trip.walk(plank, 0.4)).toBe(true);
	expect(trip.does('board', 6)).toBe(true);
	expect(trip.until(() => !!t.on && !t.on.climb, 8)).toBe(true);
	expect(t.on!.ride.id.startsWith('own-')).toBe(true);
	const off = () => ({ ahead: 1 });
	trip.until(() => false, 30, off);
	expect(isWater(m.cam.x, m.cam.z)).toBe(true);
	expect(Math.hypot(m.cam.x - pier.x, m.cam.z - pier.z)).toBeGreaterThan(8);
	// Straight on to the other bank, and there the oars rest.
	const rows = () => ({ ahead: clearance(m.cam.x, m.cam.z) > 1.4 ? 1 : 0 });
	expect(trip.until(() => t.say.does === 'leave', 400, rows)).toBe(true);
	trip.step({ act: true });
	expect(trip.until(() => !t.on, 8)).toBe(true);
	const { x, y, z } = m.walker;
	expect(whole.town.wet!(x, y, z)).toBe(false);
}
