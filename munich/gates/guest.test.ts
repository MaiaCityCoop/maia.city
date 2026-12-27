// Holds the art of getting a lift to the world: on and off everything that moves, never through a
// wall, a shut door, into the water or in front of a wheel, the same input the same journey, and
// the traffic goes its way as if nobody had asked.
import { beforeAll, describe, expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { commute } from '../engine/guest/commute';
import { Crossing } from '../engine/guest/crossing';
import { type City, Hitcher, kerbFor } from '../engine/guest/hitch';
import { pedalo } from '../engine/guest/kinds/pedalo';
import { rowboat } from '../engine/guest/kinds/rowboat';
import { lakeOf } from '../engine/guest/kinds/water';
import { Hire } from '../engine/guest/kinds/water/hire';
import { type Afloat, afloat } from '../engine/guest/kinds/water/hull';
import { clearance, jetty, onPier, wet } from '../engine/guest/kinds/water/shore';
import type { Offer, Offers } from '../engine/guest/offer';
import type { Town } from '../engine/guest/travel';
import { Trial } from '../engine/guest/trial';
import { type Parts, wholeOf } from '../engine/guest/whole';
import { groundAt, HIRE, isWater, LEVEL, toBank } from '../engine/lake/place';
import { openPassages } from '../engine/landmarks/passages';
import { whenAt } from '../engine/move/record';
import { newPose, outward } from '../engine/move/ride';
import { Space } from '../engine/move/space';
import { swing } from '../engine/move/wish';
import type { Baked } from '../engine/parts';
import { chance } from '../engine/people/random';
import { Fleet } from '../engine/play/boats/lake/fleet';
import { Boating } from '../engine/play/boats/ride/boating';
import { DAY, sunAt } from '../engine/sun';
import { buildPlan } from '../engine/traffic/network/plan';
import { placesToPark } from '../engine/traffic/parked';
import { World } from '../engine/traffic/sim/world';
import { readWays } from '../engine/under/data';
import { poseAt } from '../film/path';
import type { Shot } from '../film/types';
import { asset, ground, outlines } from './read';

const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
const townOf = (space: Space, offers: readonly Offers[], more: Partial<Town> = {}): Town => ({
	...{ space, air, offers, yards: [] },
	...more
});

describe('a thing the walker has never heard of', () => {
	/** A garden swing that goes round a pond: a floor, a rail and a gap to step through. */
	const swing = (): Offer => ({
		id: 'swing',
		kind: 'a swing',
		cabins: [
			{
				...{ length: 2, width: 1.6, height: 2.2, open: { front: false, back: false } },
				floor: { half: 0.7, back: -0.9, front: 0.9, up: 0.3, ceiling: 2 },
				doors: [{ at: [0.8, 0.3, 0], wide: 1, side: 1 }],
				seats: [{ at: [-0.3, 0.3, 0], face: 0, sit: true }]
			}
		],
		pose(time, _body, out) {
			const t = Math.max(time - 20, 0);
			const a = 0.2 * (t < 4 ? t ** 2 / 8 : t - 2);
			Object.assign(out, { x: Math.cos(a) * 9, y: 0, z: Math.sin(a) * 9, fy: 0, lean: 0 });
			out.fx = -Math.sin(a);
			out.fz = Math.cos(a);
			return true;
		},
		trip: (time, out) =>
			Object.assign(out, { speed: time > 20 ? 1.8 : 0, doors: time < 18 ? 1 : 0 })
	});

	test('is ridden like a tram, without a line about it anywhere', () => {
		const ride = swing();
		const offers: Offers = {
			to() {},
			near: (_t, _x, _y, _z, _r, out) => out.splice(0, 1, ride).length || 1
		};
		const go = new Trial(townOf(new Space(() => 0, [], undefined, []), [offers]), 1, {
			x: 10.4,
			y: 0,
			z: 0,
			yaw: 4.7
		});
		expect(go.until(() => go.t.say.does === 'board', 2)).toBe(true);
		go.press().go(3);
		expect(go.t.on?.ride.id).toBe('swing');
		go.until(() => go.time > 40, 60);
		expect(Math.hypot(go.t.m.cam.x, go.t.m.cam.z)).toBeCloseTo(9, 0);
		expect(go.seen.wrong).toEqual([]);
		expect(go.seen.jump).toBeLessThan(0.02);
	});
});

/** The Kleinhesseloher See, with nothing round it. */
const space = new Space(groundAt, []);
space.rooms.push(jetty);
const start = (seed: number, crew: boolean) => {
	const { x, z, turn } = HIRE.moorings[Math.floor(chance(seed, 1) * HIRE.moorings.length)]!;
	const lake = lakeOf([{ x, z, yaw: turn, crew }]);
	const boat = lake.boats[0]!;
	const [pose, at] = [newPose(), { x: 0, y: 0, z: 0 }];
	boat.pose(0, 0, pose);
	outward(pose, chance(seed, 2) * 0.8 - 0.4, 0.45, -2.95, at);
	at.y = LEVEL + 0.45;
	const go = new Trial(townOf(space, [lake], { wet }), 0, { ...at, yaw: boat.now.yaw });
	go.go(0.2);
	return { lake, boat, go };
};
const dry = ({ x, y, z }: { x: number; y: number; z: number }) =>
	(onPier(x, z) || !isWater(x, z)) && Math.abs(space.floor(x, y, z) - y) < 0.05;

test('boats take a guest from the jetty, land where they ask, and let them out on dry ground', () => {
	const wrong: string[] = [];
	let ashore = 0;
	for (let seed = 0; seed < 200; seed++) {
		const { boat, go } = start(seed, true);
		go.press().go(3);
		if (go.t.on?.ride !== boat || go.t.on.seat !== 1) wrong.push(`${seed}: not in the stern`);
		go.dt = 1 / 8;
		go.until(() => go.time > 8 + chance(seed, 3) ** 3 * 170, 190);
		go.press();
		if (!go.until(() => go.t.say.does === 'leave', 420)) wrong.push(`${seed}: never landed`);
		go.dt = 1 / 30;
		go.go(0.2).press().go(4);
		const foot = go.seen.feet[0];
		if (!foot || !dry(foot)) wrong.push(`${seed}: not on dry ground`);
		else if (clearance(foot.x, foot.z) < 0 && foot.y < LEVEL + 0.4) ashore++;
		wrong.push(...go.seen.wrong.map((w) => `${seed}: ${w}`));
		if (go.seen.jump > 0.05) wrong.push(`${seed}: a jump of ${go.seen.jump.toFixed(3)} m`);
		if (wrong.length > 5) break;
	}
	expect(wrong).toEqual([]);
	expect(ashore).toBeGreaterThan(20);
}, 60_000);

test('boats are rowed and pedalled by oneself, and left at any bank', () => {
	const fleet = new Fleet();
	const wrong: string[] = [];
	const kinds = new Set<string>();
	let ashore = 0;
	for (let seed = 0; seed < 200; seed++) {
		const boating = new Boating(fleet);
		boating.out = 20;
		const { own, lake, offers } = new Hire(boating, false);
		const free = own.boats.filter((b) => !own.absent(b.berthNo));
		const boat = free[Math.floor(chance(seed, 1) * free.length)]!;
		const { pose, at } = { pose: newPose(), at: { x: 0, y: 0, z: 0 } };
		boat.pose(0, 0, pose);
		outward(pose, 0, 0.45, boat.berth.stern ? -2.95 : 2.7, at);
		at.y = Math.max(groundAt(at.x, at.z), LEVEL + 0.45);
		const yaw = boat.berth.yaw + (boat.berth.stern ? 0 : Math.PI);
		const go = new Trial(townOf(space, offers, { wet }), 0, { ...at, yaw });
		go.go(0.2).press().go(3.2);
		if (go.t.on?.ride !== boat) wrong.push(`${seed}: not in ${boat.id}`);
		else kinds.add(boat.kind);
		const goal = lake.landings[Math.floor(chance(seed, 4) * lake.landings.length)]!;
		const now = afloat(0, 0, 0);
		const hull = boat.kind === 'rowboat' ? rowboat : pedalo;
		go.dt = 1 / 12;
		let near = false;
		go.go(4, { ahead: 0.6, side: chance(seed, 5) - 0.5 });
		// One in forty rows all the way; the others are set down off their landing.
		if (seed % 40)
			Object.assign(boating.craft!, {
				...{ x: goal.fromX, z: goal.fromZ, yaw: goal.yaw + chance(seed, 6) * 6 }
			});
		// Right after casting off one could still step back onto the planks.
		for (let k = 0; k < 420 * 12 && (k < 40 || go.t.say.does !== 'leave'); k++) {
			const c = boating.craft;
			if (!c) break;
			if (toBank(c.x, c.z) > -0.45) wrong.push(`${seed}: aground at ${c.x} ${c.z}`);
			Object.assign(now, { x: c.x, z: c.z, yaw: c.yaw, w: c.turn });
			now.vx = Math.sin(c.yaw) * c.v;
			now.vz = -Math.cos(c.yaw) * c.v;
			near ||= lake.pilot.steer(now, hull, goal, []) || Math.hypot(c.x - goal.x, c.z - goal.z) < 6;
			// The last metres towards the bank itself.
			if (near) towards(now, goal);
			go.step({ ahead: now.ahead, side: now.side });
			if (wrong.length > 5) break;
		}
		go.dt = 1 / 30;
		// It still glides: one presses again when the bank has gone out of reach meanwhile.
		for (let k = 0; k < 4 && !go.t.on?.climb && go.t.on; k++) {
			go.until(() => go.t.say.does === 'leave', 20);
			go.press().go(0.1);
		}
		go.go(4);
		const foot = go.seen.feet[0];
		if (!foot || !dry(foot)) wrong.push(`${seed}: ${boat.id} not on dry ground at ${goal.name}`);
		else if (foot.y < LEVEL + 0.44 || toBank(foot.x, foot.z) > 0) ashore++;
		wrong.push(...go.seen.wrong.map((w) => `${seed}: ${w}`));
		if (go.seen.jump > 0.05) wrong.push(`${seed}: a jump of ${go.seen.jump.toFixed(3)} m`);
		if (wrong.length > 5) break;
	}
	expect(wrong).toEqual([]);
	expect([...kinds].sort()).toEqual(['pedalo', 'rowboat']);
	expect(ashore).toBeGreaterThan(150);
}, 200_000);

/** Platforms of the five stations inside the ring. */
const PLATFORMS = [
	[-21, -21.9, -60],
	[-67, -10.8, 11],
	[181, -15.8, -664],
	[-646, -24.9, -306],
	[-749, -14.4, -236],
	[-644, -10.5, 432],
	[571, -18.9, 365]
] as const;

let parts: Parts;
const whole = () => wholeOf(parts);

beforeAll(() => {
	const height = ground();
	const walls = new Walls(outlines().list);
	openPassages(walls.list);
	const names = ['props', 'streets', 'lines'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	const blocked = (x: number, z: number, r: number) => walls.blocks(x, z, r);
	const plan = buildPlan(baked, height, blocked);
	const ways = readWays(asset('under') as unknown as Parameters<typeof readWays>[0]);
	const parked = placesToPark(plan, height, blocked);
	parts = { plan, parked, walls, height, baked, ways, air };
}, 120_000);

const streets = [[0, 0, 0]] as const;
test.each([
	['tram', 200, streets, 2600],
	['bus', 120, streets, 2600],
	['ubahn', 200, PLATFORMS, 60],
	['sbahn', 200, PLATFORMS, 60]
] as const)(
	'%s: %d get on, ride and get off, or see it leave',
	(kind, count, at, reach) => {
		const { lines, town } = whole();
		const make = kind.endsWith('bahn') ? lines.trains : lines.street;
		const many = commute(make, kind, at, town, { count, dt: 1 / 12, reach });
		expect(many.wrong).toEqual([]);
		expect(many.there + many.missed).toBeGreaterThan(count * 0.97);
		expect(many.there).toBeGreaterThan(count * 0.6);
		// Some hold on, some walk about, some look at it from over the roofs and come back in.
		expect(Math.min(many.held, many.walked, many.above)).toBeGreaterThan(count / 40);
		// And watched closely the eye never jumps, neither at the door nor in the gangway.
		const few = commute(make, kind, at, town, { count: 16, dt: 1 / 30, reach });
		expect(few.wrong).toEqual([]);
		expect(few.jump).toBeLessThan(0.09);
	},
	600_000
);

test('by thumb: somebody stops, touches nobody, lets one out at the kerb and is gone', () => {
	const { world, town } = whole();
	const city: City = { world, parked: parts.parked, space: town.space, walls: parts.walls, air };
	const wants = ['car', 'motorcycle', 'rickshaw', null, 'bicycle', 'van'];
	const dt = 1 / 10;
	let time = 300;
	const all: Hitcher[] = [];
	for (let i = 0; i < 24; i++)
		all.push(new Hitcher(city, i, wants[i % 6]!, time, dt, all[0]?.lifts));
	for (let n = 0; n < 4000 && all.some((h) => h.phase !== 'done'); n++) {
		time += dt;
		for (const h of all) if (h.phase !== 'done') h.step();
	}
	expect(all.flatMap((h) => h.wrong)).toEqual([]);
	const home = all.filter((h) => h.home);
	expect(home.length).toBeGreaterThan(10);
	expect(home.some((h) => h.above)).toBe(true);
	for (const kind of ['car', 'motorcycle', 'rickshaw'])
		expect(home.map((h) => h.kind)).toContain(kind);
	// What the traffic was going to do it has done, as in a world where nobody held out a hand.
	expect(all[0]!.lifts.ahead.missed).toBe(0);
	const alone = new World(parts.plan);
	alone.to(300, 12);
	alone.to(time, 12);
	expect(Buffer.from(world.now.block).equals(Buffer.from(alone.now.block))).toBe(true);
}, 600_000);

/** From a platform by S-Bahn, over the roofs, by tram, with a stranger, in a boat. */
const cross = () => {
	const city = whole();
	city.lifts.kind = true;
	const start = { x: -67, y: -10.8, z: 11, yaw: 0 };
	for (let r = 0; !city.town.space.free(start.x, start.y, start.z, 0.3, 1.8); r++) {
		start.x = -67 + Math.cos(r) * r * 0.05;
		start.z = 11 + Math.sin(r) * r * 0.05;
	}
	const one = new Crossing(city, 300, start);
	const wrong = [one.line(city.trains, 'sbahn', 60)];
	let stop: { x: number; z: number } | null = null;
	one.until(() => (stop = one.stopNear(city.street, 'tram')) !== null, 60);
	one.fly(stop!);
	wrong.push(one.line(city.street, 'tram', 12));
	const { world, lifts, town } = city;
	const at = { world, parked: parts.parked, space: town.space, walls: parts.walls, air };
	const { x, z } = one.go.t.m.walker;
	const far = (k: { x: number; z: number }) => Math.hypot(k.x - x, k.z - z);
	const kerbs = Array.from({ length: 200 }, (_, i) => kerbFor(at, lifts, i, null));
	const kerb = kerbs.sort((a, b) => far(a) - far(b))[0]!;
	one.fly(kerb);
	wrong.push(one.thumb(kerb, null), one.boat());
	return { one, wrong };
};

test('platform, S-Bahn, tram, a stranger, a boat: one move without a cut, and a film', () => {
	const { one, wrong } = cross();
	expect(wrong).toEqual(['', '', '', '']);
	expect(one.go.seen.wrong).toEqual([]);
	expect(one.cuts).toEqual([]);
	const { diary } = one.go.t;
	const rode = diary.legs.filter((l) => l.kind !== 'foot').map((l) => l.kind);
	expect([rode[0], rode[1], rode[3]]).toEqual(['sbahn', 'tram', 'rowboat']);
	// Every leg plays again as the keys of a film, a hand's breadth from what was seen.
	const { height } = one.city.town.space;
	let films = 0;
	for (const [i, leg] of diary.legs.entries()) {
		// The record keeps ten minutes.
		if (leg.kind === 'foot' || leg.from < one.go.time - 590) continue;
		films++;
		const shot = diary.shot(height, {} as Shot, i, i);
		expect(shot.lasts).toBeCloseTo(leg.until - leg.from, 0);
		for (const k of [0.2, 0.5, 0.8]) {
			const { eye } = poseAt(shot, whenAt(k) * shot.lasts);
			const y = eye[1] + height(eye[0], eye[2]);
			const spot = one.at(leg.from + k * (leg.until - leg.from));
			expect(Math.hypot(eye[0] - spot.x, y - spot.y, eye[2] - spot.z)).toBeLessThan(0.6);
		}
	}
	expect(films).toBeGreaterThan(1);
	// The same input, the same journey, to the last digit.
	expect(cross().one.path).toEqual(one.path);
}, 900_000);

/** Turns a boat to a landing and goes there slowly. */
function towards(now: Afloat, to: { x: number; z: number }): void {
	const off = swing(now.yaw, Math.atan2(to.x - now.x, now.z - to.z));
	now.side = Math.max(Math.min(off * 1.5, 1), -1);
	// A pedal boat has no way of turning on the spot.
	now.ahead = Math.hypot(now.vx, now.vz) > 0.5 ? 0 : Math.abs(off) < 0.9 ? 0.5 : 0.35;
}
