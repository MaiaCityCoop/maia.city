// Holds every way of moving to the world: nobody passes through a wall or falls through the
// ground, brakes stop where real ones do, two wheels lean into the curve, a drone hangs still in
// the wind, and the same inputs always give the same path.
import { beforeAll, describe, expect, test } from 'bun:test';
import { type Outline, Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { openPassages } from '../engine/landmarks/passages';
import { drive, driverCam, fits, parked, poseOf, type Wheels } from '../engine/move/drive';
import { flyDrone, launch, REACH } from '../engine/move/drone';
import { MAKES, type MakeName } from '../engine/move/makes';
import { newMover, scroll, stand, type Town } from '../engine/move/mover';
import { keysOf, Record, whenAt } from '../engine/move/record';
import { inward, newPose, outward, type Rides } from '../engine/move/ride';
import { Space } from '../engine/move/space';
import { flyThrough, wrongArches } from '../engine/move/trial/arches';
import { DRY, SNOW, STOPS, stop } from '../engine/move/trial/brakes';
import { company } from '../engine/move/trial/company';
import { mirrors } from '../engine/move/trial/mirrors';
import { climbOut, journey, PLATFORMS, rideAlong, steady } from '../engine/move/trial/journey';
import { type At, dice, Judge, trial, wild } from '../engine/move/trial/judge';
import { EYE, GIRTH, standing, walk } from '../engine/move/walk';
import { newCam, newWish, type Wish } from '../engine/move/wish';
import { block, lanesOf, type Street, streetOf } from '../engine/move/street';
import { yardOf } from '../engine/move/yard';
import type { Baked } from '../engine/parts';
import type { Fleet } from '../engine/traffic/fleet';
import { buildPlan } from '../engine/traffic/network/plan';
import { type Place, placesToPark } from '../engine/traffic/parked';
import type { Bars } from '../engine/traffic/sim/bars';
import { World } from '../engine/traffic/sim/world';
import { readWays } from '../engine/under/data';
import { Floors } from '../engine/under/floors';
import { Trains } from '../engine/under/trains';
import { TrainRides } from '../engine/under/trains/rides';
import { DAY, sunAt } from '../engine/sun';
import { poseAt } from '../film/path';
import type { Shot } from '../film/types';
import { asset, ground, outlines } from './read';

const height = ground();
const air = (
	weather: 'clear' | 'rain' | 'snow' | 'storm',
	season: 'summer' | 'winter' = 'summer'
) => airFor(season, weather, 12, sunAt(DAY[season], 12));
const flat = new Space(() => 0, [], undefined, []);
const names = ['props', 'streets', 'lines'] as const;
const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
let list: Outline[];
let walls: Walls;
let space: Space;
let judge: Judge;

beforeAll(() => {
	walls = new Walls(outlines().list);
	openPassages(walls.list);
	list = walls.list;
	space = new Space(height, list, baked);
	judge = new Judge(list);
}, 90_000);

/** Marienplatz, the arches of the old town hall, a lane, Odeonsplatz and the Viktualienmarkt. */
const STARTS: [number, number][] = [
	[10, 30],
	[101, 53.3],
	[300, 60],
	[150, -610],
	[60, 300]
];
const hammer = <B extends At>(
	begin: (x: number, z: number, roll: () => number) => B,
	go: (body: B, wish: Wish, i: number) => void,
	bad: (body: B) => string | false,
	up = 1
) => trial(judge, STARTS, 10_000, { begin, go, bad, up });

describe('ten thousand wild inputs', () => {
	test('begin in the open', () => {
		expect(STARTS.filter(([x, z]) => !space.free(x, height(x, z), z, GIRTH, 1.8))).toEqual([]);
	});

	test('a walker never passes a wall nor falls through the ground', () => {
		const { wrong, way } = hammer(
			(x, z, roll) => standing(x, height(x, z), z, roll() * 6),
			(w, wish) => walk(w, wish, 1 / 30, space),
			(w) => w.y < height(w.x, w.z) - 0.01 && 'under the ground'
		);
		expect(wrong).toEqual([]);
		expect(way).toBeGreaterThan(200);
	});

	test('a drone never passes a wall, an arch or the ground, racing or not', () => {
		const { wrong, way } = hammer(
			(x, z, roll) => launch(x, height(x, z) + EYE, z, roll() * 6, 0, space),
			(d, wish, i) => {
				// Down again now and then, or it would spend its time over the roofs.
				if (d.y > height(d.x, d.z) + 22) wish.up = -1;
				flyDrone(d, wish, 1 / 30, space, air(i < 1000 ? 'clear' : 'storm'), i / 30);
			},
			(d) => d.y < height(d.x, d.z) + REACH - 0.02 && 'in the ground',
			0
		);
		expect(wrong).toEqual([]);
		expect(way).toBeGreaterThan(1000);
	});

	for (const make of ['compact', 'bus', 'motorcycle', 'bike'] as const)
		test(`a ${make} never drives through a wall`, () => {
			const { wrong, way } = hammer(
				(x, z, roll) => {
					const w = parked(make, x, z, roll() * 6, space);
					for (let r = 0; !fits(w, space) && r < 600; r++) {
						w.x = x + Math.cos(r) * r * 0.1;
						w.z = z + Math.sin(r) * r * 0.1;
						w.y = space.road(w.x, height(w.x, w.z), w.z);
					}
					return w;
				},
				(w, wish) => drive(w, wish, 1 / 30, space, air('clear')),
				(w) =>
					!Number.isFinite(w.x + w.v + w.lean)
						? 'lost'
						: Math.abs(w.y - height(w.x, w.z)) > 0.35 && 'off the ground'
			);
			expect(wrong).toEqual([]);
			expect(way).toBeGreaterThan(80);
		}, 30_000);
});

test('brakes stop where measured ones do, within 15 in a hundred', () => {
	const off = STOPS.map(([make, kmh, sky, metres]) => {
		const share = stop(make, kmh, sky) / metres - 1;
		return `${make} ${kmh} ${JSON.stringify(sky)} ${Math.abs(share) < 0.15 ? 'fits' : share}`;
	});
	expect(off.filter((o) => !o.endsWith('fits'))).toEqual([]);
	// The rules ask a bus for 5 m/s² at least; standing passengers would not bear a car's stop.
	const bus = (50 / 3.6) ** 2 / (2 * stop('bus', 50, DRY));
	expect(bus).toBeGreaterThan(5);
	expect(bus).toBeLessThan(6.5);
});

test('two wheels lean into the curve, four are tipped out of it, and snow makes the curve wide', () => {
	const curve = (make: MakeName, side: number, v: number, sky = DRY) => {
		const w = parked(make, 0, 0, 0, flat);
		w.v = v;
		const wish = { ...newWish(), side, ahead: 0.4 };
		for (let i = 0; i < 90; i++) drive(w, wish, 1 / 60, flat, sky);
		return w;
	};
	for (const side of [-1, 1]) {
		for (const make of ['bike', 'motorcycle'] as const) {
			const w = curve(make, side, make === 'bike' ? 5 : 12);
			expect([Math.sign(w.lean), Math.sign(w.spin)]).toEqual([side, side]);
			// Balance: the lean is that of the push in the curve, within a degree and a half.
			expect(Math.abs(Math.tan(w.lean) - (w.v * w.spin) / 9.81)).toBeLessThan(0.027);
			// The eye tips with it, and so does the machine as it is drawn, not only its rider.
			expect(Math.sign(driverCam(w, newCam()).roll)).toBe(side);
			const drawn = { ...newPose(), kind: make };
			yardOf([drawn], () => {}).put(0, w, false);
			expect(drawn.lean).toBe(poseOf(w, newPose()).lean!);
		}
		const car = curve('compact', side, 12);
		expect(Math.sign(car.lean)).toBe(-side);
		expect(Math.sign(car.spin)).toBe(side);
	}
	const turned = (w: Wheels) => Math.abs(w.spin * w.v);
	expect(turned(curve('compact', 1, 13, SNOW))).toBeLessThan(turned(curve('compact', 1, 13)) * 0.7);
});

test('a drone without input hangs still and level, in a breeze and in rain', () => {
	for (const sky of ['clear', 'rain'] as const) {
		const d = launch(10, height(10, 30) + EYE, 30, 0.4, 0.2, space);
		const wish = newWish();
		let far = 0;
		for (let i = 0; i < 60 * 30; i++) {
			flyDrone(d, wish, 1 / 60, space, air(sky), i / 60);
			if (i > 360) far = Math.max(far, Math.hypot(d.x - d.holdX, d.y - d.holdY, d.z - d.holdZ));
			expect(d.roll).toBe(0);
		}
		expect(far).toBeLessThan(0.1);
	}
});

test('a drone starts and stops softly, and reaches the speed of a real one', () => {
	const d = launch(0, 80, 0, 0, 0, flat);
	const wish = newWish();
	const run = (n: number) => {
		let jolt = 0;
		let was: number | null = null;
		for (let i = 0; i < n; i++) {
			const v = d.vz;
			flyDrone(d, wish, 1 / 60, flat, { wind: 0, windTo: [1, 0] }, i / 60);
			const pull = (d.vz - v) * 60;
			if (was !== null) jolt = Math.max(jolt, Math.abs(pull - was) * 60);
			was = pull;
		}
		return { jolt, v: Math.hypot(d.vx, d.vz) };
	};
	run(180);
	wish.ahead = 1;
	const start = run(600);
	expect(start.v).toBeGreaterThan(11);
	expect(start.v).toBeLessThan(13);
	// A passenger on a train is comfortable up to about 5 m/s³ for a moment; a film wants the like.
	expect(start.jolt).toBeLessThan(14);
	wish.fast = 1;
	expect(run(900).v).toBeGreaterThan(25);
});

test('a drone fits through the arches of the old town hall, and not through the gable above', () => {
	expect(flyThrough(space, height, 2.6)).toBeGreaterThan(5);
	expect(flyThrough(space, height, 9)).toBeLessThan(0);
});

test('the arches are as low as the stone of the models over them', () => {
	expect(wrongArches(height)).toEqual([]);
}, 30_000);

const town = (): Town => ({ space, walls, air: air('clear'), rides: [], yards: [] });

test('the same inputs give the same path, on foot, in the air and through the one zoom', () => {
	const path = (seed: number) => {
		const out: number[] = [];
		const seen = new Set<string>();
		journey(town(), seed, 3000, (m) => {
			out.push(m.cam.x, m.cam.y, m.cam.z, m.cam.yaw, m.cam.pitch, m.cam.fov);
			seen.add(m.way);
		});
		expect(seen.size).toBeGreaterThan(1);
		expect(out.every(Number.isFinite)).toBe(true);
		return out;
	};
	expect(path(3)).toEqual(path(3));
	expect(path(3)).not.toEqual(path(4));
});

test('from the hand into the air and back to the one zoom the eye never jumps', () => {
	const m = newMover({ x: 10, z: 30, zoom: 0, yaw: 0.4, tilt: 0 });
	const here = town();
	stand(m, 10, height(10, 30), 30, 0.4, 0.5);
	const run = steady(m, here);
	run(1);
	const first = m.hint.does;
	run(3, { act: true });
	expect([first, m.way]).toEqual(['fly', 'drone']);
	run(4, { up: 1, ahead: 0.5 });
	const high = m.cam.y;
	scroll(m, 0.02, here);
	run(2);
	expect(m.way).toBe('foot');
	expect(Math.abs(m.cam.y / high - 1)).toBeLessThan(0.5);
	m.aim = 1;
	run(4);
	expect(m.cam.y).toBeGreaterThan(1500);
	// Low over the roofs the eye goes on as a drone, from right where it is.
	m.aim = 0.35;
	run(3);
	const low = m.hint.does;
	run(3, { act: true });
	expect([low, m.way]).toEqual(['fly', 'drone']);
	scroll(m, -0.02, here);
	m.aim = 0;
	const jump = run(4);
	expect(m.cam.y - m.walker.soft).toBeCloseTo(EYE, 1);
	expect(space.free(m.walker.x, m.walker.y, m.walker.z, GIRTH - 0.05, 1.8)).toBe(true);
	expect(jump).toBeLessThan(0.7);
});

test('what was flown can be filmed: the shot keeps to the path within a hand', () => {
	const [record, spot] = [new Record(), newCam()];
	const path: { x: number; y: number; z: number }[] = [];
	journey(town(), 8, 1500, (m) => {
		record.note(m.cam, 1 / 30);
		path.push({ x: m.cam.x, y: m.cam.y, z: m.cam.z });
	});
	expect(record.lasts).toBeGreaterThan(48);
	const m = record.at(20, spot);
	expect(path.some((p) => Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z) < 0.3)).toBe(true);
	// A flight, not the plunge from the sky before it.
	const d = launch(10, height(10, 30) + EYE, 30, 0.4, 0, space);
	record.clear();
	const roll = dice(5);
	const wish = newWish();
	for (let i = 0; i < 900; i++) {
		flyDrone(d, wild(roll, i, wish), 1 / 30, space, air('clear'), i / 30);
		record.note({ ...newCam(), x: d.x, y: d.y, z: d.z, yaw: d.yaw, pitch: d.pitch }, 1 / 30);
	}
	const keys = keysOf(record, height);
	const shot = { keys, lasts: 30 } as unknown as Shot;
	let off = 0;
	for (let k = 0; k <= 290; k++) {
		const { eye } = poseAt(shot, whenAt(k / 290) * 30);
		record.at((k / 290) * record.lasts, spot);
		const y = eye[1] + height(eye[0], eye[2]);
		off = Math.max(off, Math.hypot(eye[0] - spot.x, y - spot.y, eye[2] - spot.z));
	}
	expect(off).toBeLessThan(0.15);
});

test('a place inside a body and the same place in the city are one and the same', () => {
	const pose = { ...newPose(), x: 3, y: 2, z: -5, fx: 0.6, fy: 0, fz: 0.8 };
	const a = { x: 0, y: 0, z: 0 };
	const b = { ...a };
	outward(pose, 1.1, 0.4, -2, a);
	inward(pose, a.x, a.y, a.z, b);
	expect([b.x, b.y, b.z].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([1.1, 0.4, -2]);
	// Seen from above with north up, left of a body that heads north lies in the west.
	outward({ ...newPose(), fz: -1 }, 1, 0, 0, a);
	expect(a.x).toBeCloseTo(-1, 6);
	expect(MAKES.compact.eye[0]).toBeGreaterThan(0);
});

test('a mirror shows the road behind, between houses as far away as the real ones', () => {
	// A house's side is found where the space ends, to the left as well as to the right.
	for (const { side, found, before, behind, back } of mirrors(space)) {
		expect([side, back < -0.98]).toEqual([side, true]);
		expect(found).toBeWithin(4, 40);
		expect([before, behind]).toEqual([true, false]);
	}
});

/** From the street or a platform onto a seat, on to the next stop, and out again. */
const rides = (here: Town, own: Rides, [x, y, z]: readonly number[], reach: number) => {
	const { mover, first, on, sits, off, far, last } = rideAlong(
		here,
		own,
		{ x: x!, y: y!, z: z! },
		5,
		reach
	);
	expect([first.does, on, sits, last.does]).toEqual(['board', 'ride', true, 'leave']);
	expect(first.line).not.toBe('');
	expect(last.stop).not.toBe('');
	// The head sways in its seat by some centimetres and never leaves it.
	expect(off).toBeLessThan(0.06);
	expect(far).toBeGreaterThan(80);
	expect(mover.way).toBe('foot');
	const feet = mover.walker;
	expect(here.space.free(feet.x, feet.y, feet.z, GIRTH - 0.02, 1.8)).toBe(true);
};

test('and on the trains under the ground, from every station inside the ring', () => {
	const ways = readWays(asset('under') as unknown as Parameters<typeof readWays>[0]);
	const deep = new Space(height, walls.list, baked);
	deep.rooms.push(new Floors(ways));
	const trains = new TrainRides(new Trains(ways), ways);
	// Over a station one stands in the street and does not fall through to its floors.
	for (const [x, z] of STARTS) expect(deep.floor(x, height(x, z), z)).toBe(height(x, z));
	const here = { ...town(), space: deep, rides: [trains] };
	for (const at of PLATFORMS) rides(here, trains, at, 40);
	// Scrolling out on a platform leads up the stairs and on into the sky, without a cut.
	for (const [x, y, z] of PLATFORMS) {
		const { seconds, jump, above } = climbOut(here, { x, y, z });
		expect(seconds).toBeLessThan(15);
		// In a corridor at the pace of a racing cyclist: no step is 35 cm unlike the last one.
		expect(jump).toBeLessThan(3.5);
		expect(above).toBeGreaterThan(5);
	}
}, 60_000);

describe('in the traffic', () => {
	let world: World;
	let street: Street;
	let places: Place[];
	const lent = { place() {}, drive() {} } as unknown as Fleet;

	beforeAll(() => {
		const blocked = (x: number, z: number, r: number) => walls.blocks(x, z, r);
		const plan = buildPlan(baked, height, blocked);
		world = new World(plan);
		places = placesToPark(plan, height, blocked);
		const all = places.map((_, i) => i);
		street = streetOf(world, places, lent, all);
	}, 30_000);

	test('one gets on a tram, sits by its window and gets off at the next stop', () => {
		rides({ ...town(), street, rides: [street], yards: [street] }, street, [0, 0, 0], 2600);
		// Others ride along: a window seat stays free in every car, and nobody is walked through.
		const { share, full, near } = company(street, 400);
		expect([share > 2, full, near > 0.45]).toEqual([true, 0, true]);
	}, 30_000);

	test('whoever stands on a lane is seen by those who come', () => {
		const { plan } = world;
		const lanes = lanesOf(world);
		const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
		plan.paths.at(40, plan.paths.length[40]! / 2, spot);
		const put: [number, number][] = [];
		const bars = { put: (path: number, at: number) => put.push([path, at]) } as unknown as Bars;
		const who = { x: spot.x, z: spot.z, fx: 1, fz: 0, v: 0, half: 0.4, wide: 0.4 };
		block(lanes, who, bars, plan.rails);
		const [, at] = put.find(([path]) => path === 40)!;
		expect(plan.paths.length[40]! / 2 - at).toBeGreaterThan(0.3);
		expect(plan.paths.length[40]! / 2 - at).toBeLessThan(3.5);
		put.length = 0;
		block(lanes, { ...who, x: 0, z: 20 }, bars, plan.rails);
		expect(put).toEqual([]);
	});
});
