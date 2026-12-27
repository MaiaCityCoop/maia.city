// What a stranger with a phone stumbled over: a wall before the nose after a pinch, a place thrown
// away by a tipped view, a skyline without a sky, a menu that says nothing when there is no train.
import { beforeAll, expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { coming } from '../engine/guest/coming';
import { openPassages } from '../engine/landmarks/passages';
import { goTo } from '../engine/move/flight';
import { newGrip } from '../engine/move/grip';
import { type Mover, newMover, stand, step, type Town } from '../engine/move/mover';
import { Space } from '../engine/move/space';
import { newWish } from '../engine/move/wish';
import { DAY, sunAt } from '../engine/sun';
import { fovOn, raised } from '../engine/zoom';
import { reaches } from '../ui/move/above';
import { Hands } from '../ui/move/hands';
import { ahead } from '../ui/move/tips';
import { NONE } from '../ui/move/words';
import { ground, outlines } from './read';

const PHONE = { clientWidth: 390, clientHeight: 844 };
const ASPECT = PHONE.clientWidth / PHONE.clientHeight;
const FRAME = 1 / 60;
const height = ground();
let town: Town;
beforeAll(() => {
	const walls = new Walls(outlines().list);
	openPassages(walls.list);
	const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	town = { space: new Space(height, walls.list), walls, air, rides: [], yards: [] };
}, 90_000);

const wish = newWish();
const goes = (m: Mover, seconds: number, dt = FRAME, each: () => void = () => {}) => {
	for (let t = 0; t < seconds; t += dt) {
		step(m, wish, dt, t, town);
		each();
	}
};
/** Half the picture's height as an angle. */
const half = (m: Mover) => (fovOn(m.cam.fov, ASPECT) * Math.PI) / 360;

/** Up with two fingers from the street, and down again to what lies between them. */
function upAndDown(k: number, dt: number) {
	const [x, z] = [((k * 37) % 160) * 10 - 800, ((k * 53) % 160) * 10 - 800];
	if (town.walls!.blocks(x, z, 0.6)) return null;
	const m = newMover({ x, z, zoom: 0, yaw: k, tilt: 0 });
	stand(m, x, height(x, z), z, k, 0);
	goes(m, 0.1);
	const between = () => newGrip(Math.sin(k) * 0.56, 0.1 - Math.cos(k * 3) * 0.4, ASPECT);
	m.grip = between();
	m.aim = 0.66;
	goes(m, 2, dt);
	const { pitch } = m.cam;
	m.grip = between();
	m.aim = 0;
	let under = 0;
	goes(m, 3.5, dt, () => {
		const roof = town.walls!.roof(m.cam.x, m.cam.z);
		if (roof !== null && m.cam.y < roof) under++;
	});
	return { m, pitch, under };
}

test('after a pinch down one looks along a free way, and came through no roof', () => {
	const [wall, roofs]: [number[], number[]] = [[], []];
	for (let k = 0; k < 90; k++) {
		const went = upAndDown(k, k % 2 ? FRAME : 0.085);
		if (!went) continue;
		const { walker: w, view } = went.m;
		expect(view.zoom).toBe(0);
		const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
		const [x, z] = [w.x + sin * 3, w.z - cos * 3];
		if (!town.space.free(x, town.space.floor(x, w.y, z), z, 0.2, 1.8)) wall.push(k);
		if (went.under) roofs.push(k);
	}
	expect(wall).toEqual([]);
	expect(roofs).toEqual([]);
}, 60_000);

test('a pinch from the street ends with the horizon in the upper fifth of the picture', () => {
	const { m, pitch } = [0, 1, 2, 3].map((k) => upAndDown(k, FRAME)).find((it) => it)!;
	goTo(m, 0, 0, town);
	m.aim = 0.66;
	goes(m, 2);
	const up = Math.tan(-pitch) / Math.tan(half(m));
	expect(up).toBeGreaterThan(0.6);
	expect(up).toBeLessThan(1);
});

test('two fingers tip the view, and the eye stays where it is', () => {
	const m = newMover({ x: -60, z: 120, zoom: 0.68, yaw: 0.4, tilt: 0.55 });
	const hands = Object.assign(new Hands(), { above: true });
	const turns = () => {
		hands.step(FRAME);
		reaches(m, hands, town, PHONE);
		Object.assign(wish, { turn: hands.turn, tilt: hands.tilt });
		hands.read();
		step(m, wish, FRAME, 0, town);
	};
	for (let i = 0; i < 5; i++) turns();
	const from = { ...m.cam };
	hands.press(1, 150, 500, 0);
	hands.press(2, 250, 500, 0);
	const seen: number[] = [];
	for (let i = 1; i <= 120; i++) {
		const y = 500 + Math.sin((i / 60) * Math.PI) * 90;
		hands.move(1, 150, y, i * 16);
		hands.move(2, 250, y, i * 16);
		turns();
		expect(Math.hypot(m.cam.x - from.x, m.cam.z - from.z)).toBeLessThan(2);
		seen.push(m.cam.pitch);
	}
	hands.cancel();
	Object.assign(wish, { turn: 0, tilt: 0 });
	expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.4);
	// All but the few pixels it takes to be sure of what two fingers mean.
	expect(Math.abs(m.cam.pitch - from.pitch)).toBeLessThan(0.08);
});

test('a place from the menu lies in the middle of the picture, however one looked before', () => {
	for (const tilt of [-0.4, 0.2, 0.7]) {
		const m = newMover({ x: 500, z: -300, zoom: 0.7, yaw: 1, tilt });
		goes(m, 0.2);
		goTo(m, 0, 40, town);
		goes(m, 2);
		const down = Math.atan2(m.cam.y - height(0, 40), Math.hypot(m.cam.x, m.cam.z - 40));
		expect(Math.abs(Math.tan(down + m.cam.pitch) / Math.tan(half(m)))).toBeLessThan(0.1);
	}
});

// Words at a stop, in a tram and in vain.

const ride = (x: number, fx: number, line: string) => ({
	...{ id: line, kind: 'tram', cabins: [] },
	pose: (_t: number, _b: number, out: object) => !!Object.assign(out, { x, y: 0, z: 0, fx, fz: 0 }),
	trip: (_t: number, out: object) =>
		void Object.assign(out, { line, to: 'Westfriedhof', stop: 'Tal' })
});
const offers = (...all: ReturnType<typeof ride>[]) => [
	{
		to: () => {},
		near: (_t: number, _x: number, _y: number, _z: number, _r: number, out: object[]) => {
			all.forEach((it, i) => void (out[i] = it));
			return all.length;
		}
	}
];

test('at a stop one reads which tram comes and how far away it is, not the one that has left', () => {
	const at = { x: 0, y: 0, z: 0 };
	const all = offers(ride(-240, 1, '21'), ride(80, 1, '19'));
	expect(coming({ offers: all as never }, at, 0)).toBe('Tram 21 to Westfriedhof is 250 m away');
	expect(coming({ offers: offers(ride(5, 1, '19')) as never }, at, 0)).toMatch(/19 .* is here$/);
	expect(coming({ offers: [] }, at, 0)).toBe('');
});

test('in a moving tram one reads where one can get off, and in vain nobody asks for a train', () => {
	const on = { ride: { kind: 'tram' } };
	const say = (does: string) => ahead({ on, say: { does, stop: 'Lenbachplatz' } } as never);
	expect(say('sit')).toBe('Next stop Lenbachplatz, then you can get off');
	expect([say('leave'), ahead({ on: null, say: {} } as never)]).toEqual(['', '']);
	for (const text of Object.values(NONE))
		expect(text).toMatch(/^There is no way to .{4,30} right now/);
});

test('before the ground is there one sees the sky only', () => {
	for (const [pitch, fov] of [
		[-0.95, 50],
		[0, 38]
	] as const)
		expect(pitch + raised(pitch, fov) - (fov * Math.PI) / 360).toBeGreaterThan(0);
});
