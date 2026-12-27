// The film camera, held to what is known outside it: the angles and depths of field printed in
// photographers' tables, what an eye would notice as a pattern or a jump, and the sun and the
// weather that the city really has at the hour a world is set in.
import { expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { type Carriage, SWAYS, swayAt } from '../engine/lens/carry';
import { dropsAt, WORDS } from '../engine/lens/drops';
import { DRAWN } from '../engine/lens/checks/drawn';
import { eyed } from '../engine/lens/checks/grain';
import { LAID } from '../engine/lens/checks/laid';
import { standing } from '../engine/lens/checks/near';
import { drawable } from '../engine/lens/checks/pictures';
import { focusedOn, openWorlds } from '../engine/lens/checks/street';
import { GRAINS, grainPicture, shiftAt } from '../engine/lens/grain';
import { dimmedAt, resolve, turn, unreal } from '../engine/lens/lights';
import { confusion, farBlur, fovOf, GATE, mmOf, pull, sharpBetween } from '../engine/lens/optics';
import { hold, stock } from '../engine/lens/stock';
import type { Baked } from '../engine/parts';
import { DAY, sunAt } from '../engine/sun';
import { type Ground, type Spot, type Take, takenAt, type Taking } from '../film/lens';
import { poseAt } from '../film/path';
import { SERIES } from '../film/series';
import { apart, inherit, offered, shines, WORLDS } from '../film/worldof';
import { asset, ground, outlines } from './read';

const RAD = Math.PI / 180;
const flat: Ground = { height: () => 0 };
const shot = (take?: Take, more: Partial<Taking> = {}): Taking => ({
	id: 'trial',
	place: 'Marienplatz',
	lasts: 10,
	layers: ['map'],
	world: { hour: 12, season: 'summer', weather: 'clear' },
	keys: [{ eye: [0, 1.7, 0], look: [0, 1.7, -10], fov: 42 }],
	cues: [],
	take,
	...more
});

test('a focal length has the angle that is printed on every lens', () => {
	// Across a picture 36 mm wide: 24 mm 73.7 degrees, 35 mm 54.4, 50 mm 39.6, 85 mm 23.9.
	for (const [mm, across] of [
		[24, 73.7],
		[35, 54.4],
		[50, 39.6],
		[85, 23.9]
	] as const) {
		const up = Math.tan((fovOf(mm) / 2) * RAD);
		expect(2 * Math.atan((up * GATE.wide) / GATE.high) * (1 / RAD)).toBeCloseTo(across, 1);
		expect(mmOf(fovOf(mm))).toBeCloseTo(mm, 6);
	}
});

test('depth of field is what the tables say', () => {
	// 50 mm, f/2, 3 m, full frame, 0.03 mm allowed: sharp from 2.80 to 3.23 m.
	const [near, far] = sharpBetween(50, 2, 3, 0.03);
	expect(near).toBeCloseTo(2.8, 2);
	expect(far).toBeCloseTo(3.23, 2);
	// 24 mm at f/11 set to 1.8 m reaches the horizon: its hyperfocal distance is 1.77 m.
	expect(sharpBetween(24, 11, 1.8, 0.03)[1]).toBe(Infinity);
	// The edges of that depth are where the circle is just as wide as allowed, on either side.
	expect(confusion(50, 2, 3, near)).toBeCloseTo(-0.03, 5);
	expect(confusion(50, 2, 3, far)).toBeCloseTo(0.03, 5);
	expect(confusion(50, 2, 3, 3)).toBe(0);
});

test('a lamp far behind swells with the opening and never beyond its limit', () => {
	const wide = farBlur(50, 1.4, 4);
	expect(farBlur(50, 2.8, 4)).toBeCloseTo(wide / 2, 9);
	// By hand: 50 * 50 / (1.4 * 3950) = 0.452 mm on 20.25 mm of picture, half of it as a radius.
	expect(wide).toBeCloseTo(0.452 / 20.25 / 2, 4);
	// What the shader works out for a distance is the same circle.
	for (const z of [1.5, 3, 4, 9, 400])
		expect(wide * (1 - 4 / z)).toBeCloseTo(confusion(50, 1.4, 4, z) / GATE.high / 2, 9);
});

test('the focus travels between two things and stays on whoever is followed', () => {
	const at = (take: Take, second: number, ground = flat) =>
		takenAt(shot(take), second, ground)!.sharp!.metres;
	const two: Take = {
		lens: {
			stop: 2,
			focus: [
				[1, { at: [0, 1.7, -3] }],
				[3, { at: [4, 1.7, -30] }]
			]
		}
	};
	expect(at(two, 0)).toBeCloseTo(3, 6);
	// The distance counts along the way one looks, as the depth picture does, not to the side.
	expect(at(two, 5)).toBeCloseTo(30, 6);
	let last = 3;
	for (let t = 1; t <= 3; t += 0.05) {
		expect(at(two, t)).toBeGreaterThanOrEqual(last - 1e-9);
		last = at(two, t);
	}
	// A focus ring turns evenly in one over the distance, so half way is 5.45 m and not 16.5.
	expect(pull(3, 30, 0.5)).toBeCloseTo(5.4545, 3);
	expect(at(two, 2)).toBeCloseTo(5.4545, 3);
	const walker: Ground = {
		height: () => 0,
		where: () => ({ x: 0, y: 0, z: -7, heading: 0, speed: 0, half: 0.2, gone: 0 })
	};
	const who = { kind: 'person', number: 5 } as const;
	expect(at({ lens: { stop: 2, focus: who } }, 0, walker)).toBeCloseTo(7, 6);
	// Nobody by that number: what the camera looks at is sharp instead.
	expect(at({ lens: { stop: 2, focus: who } }, 0)).toBeCloseTo(10, 6);
});

test('grain has no weight, no clouds, no direction, and is new with every picture', () => {
	const { mean: weight, power, alike, clouds } = eyed(grainPicture());
	// A picture gets neither lighter nor darker by it.
	expect(Math.abs(weight)).toBeLessThan(0.004);
	expect(power).toBeWithin(0.85, 1.1);
	// Alike only to its neighbour, equally in every direction, and to nothing farther off.
	expect(Math.abs(alike(1, 0) - alike(0, 1))).toBeLessThan(0.03);
	for (const [dx, dy] of [
		[4, 0],
		[0, 4],
		[7, 7],
		[16, 0],
		[64, 32],
		[128, 128]
	])
		expect(Math.abs(alike(dx!, dy!))).toBeLessThan(0.035);
	// No clouds: squares of 16 pixels are all equally bright.
	expect(clouds).toBeLessThan(0.06);
	const n = GRAINS;
	// From picture to picture it jumps far, and never twice the same way: nothing drifts.
	const ways: number[][] = [];
	for (let f = 0; f < 240; f++) {
		const [a, b] = [shiftAt(f, 7), shiftAt(f + 1, 7)];
		const way = [0, 1].map((k) => ((b[k]! - a[k]! + n * 1.5) % n) - n / 2);
		expect(Math.hypot(way[0]!, way[1]!)).toBeGreaterThan(20);
		ways.push(way);
	}
	const mean = [0, 1].map((k) => ways.reduce((s, w) => s + w[k]!, 0) / ways.length);
	expect(Math.hypot(mean[0]!, mean[1]!)).toBeLessThan(20);
	expect(shiftAt(100, 7)).toEqual(shiftAt(100, 7));
	expect(shiftAt(100, 7)).not.toEqual(shiftAt(100, 8));
});

test('whoever carries the camera moves it a little, smoothly, and comes back', () => {
	const most: Record<Carriage, number> = {
		tripod: 0,
		dolly: 0.004,
		shoulder: 0.05,
		drone: 0.14,
		boat: 0.09,
		tram: 0.02
	};
	for (const how of Object.keys(SWAYS) as Carriage[]) {
		const at = (t: number) => ({ ...swayAt(how, t, t * 1.3, 1.3, 3) });
		const mean = { x: 0, y: 0, roll: 0 };
		let still = true;
		for (let i = 0; i < 6000; i++) {
			const s = at(i / 50);
			const next = at(i / 50 + 1 / 240);
			expect(Math.hypot(s.x, s.y, s.z)).toBeLessThanOrEqual(most[how]);
			expect(Math.max(Math.abs(s.yaw), Math.abs(s.pitch), Math.abs(s.roll))).toBeLessThan(0.05);
			// Less than half a metre a second, less than ten degrees a second: no jolt.
			expect(Math.hypot(next.x - s.x, next.y - s.y, next.z - s.z) * 240).toBeLessThan(0.5);
			expect(Math.abs(next.pitch - s.pitch) * 240).toBeLessThan(10 * RAD);
			mean.x += s.x / 6000;
			mean.y += s.y / 6000;
			mean.roll += s.roll / 6000;
			if (s.x || s.y || s.roll) still = false;
		}
		expect(still).toBe(how === 'tripod');
		expect(Math.hypot(mean.x, mean.y)).toBeLessThan(0.006);
		expect(Math.abs(mean.roll)).toBeLessThan(0.002);
		expect(at(4.2)).toEqual(at(4.2));
	}
});

/** A tram on a round track of 60 m, 8 m a second. */
const ROUND = 60;
const tram =
	(time: number): NonNullable<Ground['where']> =>
	(_who, back): Spot => {
		const a = (time * 8 - back) / ROUND;
		return {
			...{ x: Math.sin(a) * ROUND, y: 5, z: -Math.cos(a) * ROUND },
			...{ heading: a + Math.PI / 2, speed: 8, half: 13, gone: time * 8 }
		};
	};

test('always at the height of the wheels is one line, also in a curve', () => {
	const take: Take = {
		follow: { who: { kind: 'tram', number: 3 }, height: 0.35, back: -9, side: 2.6 }
	};
	let before: number[] | null = null;
	for (let t = 0; t < 10; t += 0.1) {
		const ground: Ground = { height: () => 5, where: tram(t) };
		const now = takenAt(shot(take), t, ground)!;
		const here = tram(t)({ kind: 'tram', number: 3 }, 0)!;
		expect(now.eye[1]).toBeCloseTo(5.35, 6);
		// It keeps its distance from the middle of the tram.
		const away = Math.hypot(now.eye[0] - here.x, now.eye[2] - here.z);
		expect(away).toBeCloseTo(Math.hypot(9, 2.6), 5);
		// In front of it and to its right.
		const ahead = [Math.sin(here.heading), -Math.cos(here.heading)] as const;
		const [dx, dz] = [now.eye[0] - here.x, now.eye[2] - here.z];
		expect(dx * ahead[0] + dz * ahead[1]).toBeGreaterThan(8);
		expect(-dx * ahead[1] + dz * ahead[0]).toBeGreaterThan(1);
		if (before) {
			const pace = Math.hypot(now.eye[0] - before[0]!, now.eye[2] - before[2]!) / 0.1;
			expect(pace).toBeWithin(6, 11);
		}
		before = now.eye;
	}
});

test('the shutter sees only the way the camera went, and what goes along stays sharp', () => {
	const keys: Taking['keys'] = [
		{ eye: [0, 2, 0], look: [0, 2, -10], fov: 40 },
		{ eye: [12, 2, 0], look: [12, 2, -10], fov: 40 }
	];
	const at = takenAt(shot({ lens: { shutter: 180 } }, { keys }), 5, flat)!;
	const open = 0.5 / 24;
	const then = poseAt(shot(undefined, { keys }), 5 - open).eye[0];
	expect(at.opened!.eye[0]).toBeCloseTo(then, 9);
	expect(at.eye[0] - then).toBeWithin(0.03, 0.06);
	// Without a shutter, and on a tripod, there is nothing to sweep.
	expect(takenAt(shot({ lens: { stop: 2 } }, { keys }), 5, flat)!.opened).toBeNull();
	const take: Take = {
		lens: { shutter: 180 },
		follow: { who: { kind: 'tram', number: 1 }, height: 2, back: 12, side: 0 }
	};
	const { along, eye, opened } = takenAt(shot(take), 4, { height: () => 5, where: tram(4) })!;
	expect(Math.hypot(...along!.moved)).toBeCloseTo(8 * open, 3);
	// Tram and camera went the same way, so between them nothing moved.
	for (const k of [0, 2]) expect(eye[k]! - opened!.eye[k]!).toBeCloseTo(along!.moved[k]!, 1);
});

test('drops run down the glass and nowhere jump', () => {
	const now = new Float32Array(4000);
	const next = new Float32Array(4000);
	const again = new Float32Array(4000);
	let [seen, ran] = [0, 0];
	for (let i = 0; i < 400; i++) {
		const t = i * 0.37;
		const count = dropsAt(t, 1, 5, 16 / 9, now);
		expect(dropsAt(t + 1 / 480, 1, 5, 16 / 9, next)).toBe(count);
		for (let k = 0; k < count * WORDS; k += WORDS) {
			const [x, y, r] = [now[k]!, now[k + 1]!, now[k + 2]!];
			const [x2, y2, r2] = [next[k]!, next[k + 1]!, next[k + 2]!];
			expect(r).toBeWithin(0, 0.05);
			expect(Math.abs(r2 - r)).toBeLessThan(0.004);
			// Only a drop too small to see may take another place.
			if (Math.min(r, r2) < 0.0004) continue;
			seen++;
			expect(y2 - y).toBeWithin(-1e-6, 0.004);
			expect(Math.abs(x2 - x)).toBeLessThan(0.002);
			if (y2 > y + 1e-6) ran++;
		}
	}
	expect(seen).toBeGreaterThan(4000);
	expect(ran).toBeGreaterThan(200);
	const count = dropsAt(12.5, 0.6, 5, 16 / 9, now);
	expect(dropsAt(12.5, 0.6, 5, 16 / 9, again)).toBe(count);
	expect(again).toEqual(now.map((v, i) => (i < count * WORDS ? v : again[i]!)));
	expect(dropsAt(3, 0, 5, 16 / 9, now)).toBe(0);
	expect(count).toBeLessThan(dropsAt(12.5, 1, 5, 16 / 9, now));
});

test('only lights that are there can be turned, and never into a sun', () => {
	const lights: Take['lights'] = [
		{ turn: 'lamp', at: [0, 5, 0], within: 60, much: 0.2 },
		{
			turn: 'lamp',
			at: [10, 5, 0],
			within: 2,
			much: [
				[1, 0],
				[2, 40]
			]
		},
		{ turn: 'window', at: [300, 9, 0], much: 0 }
	];
	turn(resolve(lights, 9, flat));
	expect(dimmedAt(30, 5, 0, 'lamp')).toBeCloseTo(0.2, 6);
	// The later line wins, and two stops up is the most a real lamp can be believed.
	expect(dimmedAt(10, 5, 0, 'lamp')).toBe(4);
	expect(dimmedAt(10, 5, 0, 'window')).toBe(1);
	expect(dimmedAt(300, 9, 0, 'window')).toBe(0);
	expect(dimmedAt(90, 5, 0, 'lamp')).toBe(1);
	turn(resolve(lights, 0, flat));
	expect(dimmedAt(10, 5, 0, 'lamp')).toBe(0);
	turn(resolve(undefined, 0, flat));
	expect(dimmedAt(10, 5, 0, 'lamp')).toBe(1);
	// The window over the empty square is none, and is found before anybody films it.
	const there = [{ turn: 'lamp' as const, at: [10.5, 5, 0] as [number, number, number] }];
	expect(unreal(lights, there, flat)).toEqual([lights[2]!]);
	const strike: Take['lights'] = [{ turn: 'lightning', second: 4, towards: [900, -400] }];
	const power = (t: number) => resolve(strike, t, flat).stroke!.power;
	expect(power(3.99)).toBe(0);
	expect(power(4.01)).toBeGreaterThan(0.5);
	expect(power(6)).toBeLessThan(0.01);
	expect(resolve(strike, 4.01, flat).stroke).toMatchObject({ x: 900, z: -400, bolt: true });
});

test('the same second is the same picture, whatever was shown before', () => {
	const take: Take = {
		...WORLDS['rain-at-night'].take,
		carried: { how: 'shoulder' }
	};
	const at = (t: number) => {
		const taken = takenAt(shot(take), t, flat)!;
		hold(taken);
		return JSON.stringify([taken, stock]);
	};
	const first = at(3.25);
	at(9);
	at(0);
	expect(at(3.25)).toBe(first);
	hold(null);
	expect(stock.uGraded.value).toBe(0);
	expect(stock.uStop.value).toBe(1);
	expect(stock.uHeld.value).toBe(0);
	expect(stock.uGrain.value.x).toBe(0);
});

test('every shot from before the lens is left exactly as it was', () => {
	for (const e of SERIES)
		for (const s of e.shots)
			if (!(s as Taking).take) expect(takenAt(s, s.lasts / 2, flat)).toBeNull();
	// And a shot that asks for nothing in particular stands where its keys say.
	const s = shot({});
	const { eye, look, fov, roll, sharp, opened, colour } = takenAt(s, 4, flat)!;
	const pose = poseAt(s, 4);
	expect({ eye, look, fov }).toEqual(pose);
	expect([roll, sharp, opened, colour]).toEqual([0, null, null, null]);
});

test('eight worlds, and no two of them can be mistaken for each other', () => {
	const all = Object.values(WORLDS);
	expect(all.length).toBe(8);
	for (const a of all)
		for (const b of all) {
			if (a === b) continue;
			const n = apart(a, b);
			expect(`${a.name} and ${b.name}: ${n.join(', ')}`).toMatch(/(.*, ){3}/);
		}
});

test('what rules a world really shines there at that hour', () => {
	for (const w of Object.values(WORLDS)) {
		const sun = sunAt(DAY[w.world.season], w.world.hour);
		const air = airFor(w.world.season, w.world.weather, w.world.hour, sun);
		expect(`${w.name}: ${shines(w.rules, sun.altitude, air)}`).toBe(`${w.name}: true`);
	}
	// And the check is worth something: no sun rules a night, no lamp a noon.
	const noon = sunAt(DAY.summer, 13);
	const clear = airFor('summer', 'clear', 13, noon);
	expect(shines('lamps', noon.altitude, clear)).toBe(false);
	expect(shines('low sun', noon.altitude, clear)).toBe(false);
});

test('a shot inherits its world and changes only what it names', () => {
	const w = WORLDS['fog-at-dawn'];
	const { take: _take, world: _world, ...bare } = shot();
	const same = inherit(w, bare);
	expect(same.world).toEqual(w.world);
	expect(same.take).toEqual(w.take);
	const other = inherit(w, {
		...bare,
		world: { hour: 9 },
		take: { lens: { mm: 35 }, colour: { grain: 0 } }
	});
	expect(other.world).toEqual({ ...w.world, hour: 9 });
	expect(other.take.lens).toEqual({ ...w.take.lens, mm: 35 });
	expect(other.take.colour).toEqual({ ...w.take.colour, grain: 0 });
	expect(other.take.carried).toEqual(w.take.carried!);
	// The world itself is not touched by what a shot does to it.
	expect(inherit(w, bare)).toEqual(same);
});

for (const [name, check] of LAID) test(name, check);

test('a lens that says it is open is open, onto something that really stands there', () => {
	openWorlds();
	const baked = Object.fromEntries(
		['ground', 'buildings', 'props', 'streets'].map((name) => [name, asset(name)])
	) as Baked;
	const height = ground();
	focusedOn({ ...standing(baked, height, new Walls(outlines().list)), height });
}, 60000);

for (const [name, check] of DRAWN) test.skipIf(!drawable)(name, check, 170000);

test('no world is offered to a film before a picture of it was judged', () => {
	expect(offered().map((w) => w.name)).not.toContain('under-the-city');
	for (const w of offered()) expect(w.unseen).toBeUndefined();
});
