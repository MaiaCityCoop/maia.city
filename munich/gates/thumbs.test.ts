// Fingers on the picture: a thumb that walks and one that looks around, a pinch from the eyes to
// the skyline and back without a jump, a city that stays under the finger, and a safe landing.
import { beforeAll, expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { openPassages } from '../engine/landmarks/passages';
import { type Grip, touched } from '../engine/move/grip';
import { rise } from '../engine/move/flight';
import { type Mover, newMover, stand, step, type Town } from '../engine/move/mover';
import { inRiver } from '../engine/move/river';
import { Space } from '../engine/move/space';
import { EYE, GIRTH } from '../engine/move/walk';
import { newWish } from '../engine/move/wish';
import type { Baked } from '../engine/parts';
import { DAY, sunAt } from '../engine/sun';
import { fovOn, WALK } from '../engine/zoom';
import { reaches } from '../ui/move/above';
import { Hands } from '../ui/move/hands';
import { asset, ground, outlines } from './read';

/** A phone held upright, in the pixels of a page. */
const PHONE = { clientWidth: 390, clientHeight: 844 };
const ASPECT = PHONE.clientWidth / PHONE.clientHeight;
const FRAME = 1 / 60;

/** Fingers with a clock: every call is one of theirs, and time goes on by itself. */
function fingers(above: boolean) {
	const hands = new Hands();
	hands.above = above;
	let t = 1000;
	return {
		hands,
		wait: (ms: number) => void (t += ms),
		down: (id: number, x: number, y: number) => hands.press(id, x, y, t),
		to: (id: number, x: number, y: number) => hands.move(id, x, y, t),
		up: (id: number) => hands.release(id, t)
	};
}

// What fingers mean.

test('in the street a drag looks around, and a tap reaches for what is in front', () => {
	const f = fingers(false);
	f.down(1, 200, 400);
	f.wait(16);
	// The eye goes where the thumb goes, as in every game on a phone: left is left, up is up.
	f.to(1, 150, 380);
	expect([f.hands.turn < -0.1, f.hands.tilt > 0.02, f.hands.grip]).toEqual([true, true, null]);
	f.hands.read();
	f.to(1, 230, 440);
	expect([f.hands.turn > 0.1, f.hands.tilt < -0.02]).toEqual([true, true]);
	f.up(1);
	expect(f.hands.tapped).toBe(false);
	f.hands.read();
	f.down(2, 200, 400);
	f.wait(90);
	f.to(2, 203, 402);
	f.up(2);
	expect(f.hands.tapped).toBe(true);
});

test('a long press is no tap, and neither is what is left of a pinch', () => {
	const f = fingers(false);
	f.down(1, 200, 400);
	f.wait(600);
	f.up(1);
	f.down(1, 200, 400);
	f.down(2, 260, 400);
	f.wait(80);
	f.up(1);
	f.up(2);
	expect(f.hands.tapped).toBe(false);
});

test('two fingers coming together zoom out by just that factor, wherever they are', () => {
	const f = fingers(true);
	f.down(1, 100, 300);
	f.down(2, 300, 300);
	let apart = 1;
	for (let i = 1; i <= 50; i++) {
		f.wait(16);
		f.to(1, 100 + i, 300);
		f.to(2, 300 - i, 300);
		apart *= f.hands.apart;
		f.hands.read();
	}
	// Also what it takes to be sure of a pinch counts, or the city would slip from the fingers.
	expect(apart).toBeCloseTo(0.5, 6);
	expect(f.hands.grip).toEqual({ x: 200, y: 300 });
});

test('fingers that turn turn the city, two side by side tip it, and neither zooms', () => {
	const f = fingers(true);
	const round = (a: number) => {
		f.to(1, 200 - Math.cos(a) * 80, 400 - Math.sin(a) * 80);
		f.to(2, 200 + Math.cos(a) * 80, 400 + Math.sin(a) * 80);
	};
	f.down(1, 120, 400);
	f.down(2, 280, 400);
	for (let a = 0; a <= 1; a += 0.02) round(a);
	expect(f.hands.turn).toBeLessThan(-0.7);
	expect(f.hands.turn).toBeGreaterThan(-1);
	expect(f.hands.apart).toBeCloseTo(1, 1);
	// A slow phone tells of long strides, first of one finger and then of the other.
	for (const stride of [6, 40]) {
		f.up(1);
		f.up(2);
		f.hands.read();
		f.down(1, 150, 500);
		f.down(2, 250, 500);
		for (let y = 500 - stride; y >= 380; y -= stride) {
			f.to(1, 150, y);
			f.to(2, 250, y);
		}
		expect(f.hands.tilt).toBeGreaterThan(0.3);
		expect([f.hands.turn, f.hands.apart]).toEqual([0, 1]);
	}
});

test('a second finger that joins a drag begins a pinch, whatever the first one did before', () => {
	const f = fingers(true);
	f.down(1, 100, 600);
	for (let y = 600; y > 450; y -= 10) f.to(1, 100, y);
	f.down(2, 300, 450);
	for (let i = 0; i < 40; i += 4) {
		f.to(1, 100 + i, 450);
		f.to(2, 300 - i, 450 - i / 4);
	}
	expect(f.hands.apart).toBeLessThan(0.9);
	expect(f.hands.tilt).toBe(0);
});

test('a flick slides on and dies away, a finger that rested first does not', () => {
	const flick = (rest: number) => {
		const f = fingers(true);
		f.down(1, 200, 500);
		for (let i = 1; i <= 12; i++) {
			f.wait(16);
			f.to(1, 200, 500 - i * 14);
		}
		f.wait(rest);
		f.up(1);
		const { y } = f.hands.grip!;
		let fastest = 0;
		for (let i = 0, last = y; i < 60; i++) {
			f.hands.step(FRAME);
			fastest = Math.max(fastest, Math.abs(f.hands.grip!.y - last));
			last = f.hands.grip!.y;
		}
		return { far: y - f.hands.grip!.y, fastest };
	};
	expect(flick(4).far).toBeGreaterThan(120);
	expect(flick(4).fastest).toBeLessThan(16);
	expect(flick(200).far).toBe(0);
});

test('two quick taps name a place, two slow ones do not', () => {
	for (const [between, named] of [
		[120, true],
		[700, false]
	] as const) {
		const f = fingers(true);
		for (const x of [180, 188]) {
			f.down(1, x, 300);
			f.wait(60);
			f.up(1);
			f.wait(between);
		}
		expect(f.hands.place !== null).toBe(named);
	}
});

let town: Town;
const height = ground();
beforeAll(() => {
	const walls = new Walls(outlines().list);
	openPassages(walls.list);
	const names = ['props', 'streets', 'lines'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	town = { space: new Space(height, walls.list, baked), walls, air, rides: [], yards: [] };
}, 90_000);

const wish = newWish();
/** Frames of whoever is moved by these fingers; gives back the hardest jolt of the eye: how much
 * its step differs from the one before, in shares of its height over the ground. */
function frames(m: Mover, hands: Hands, n: number, each: (i: number) => void = () => {}): number {
	let jolt = 0;
	let last: number[] | null = null;
	for (let i = 0; i < n; i++) {
		hands.above = m.way === 'foot' && m.view.zoom >= WALK;
		each(i);
		hands.step(FRAME);
		reaches(m, hands, town, PHONE);
		Object.assign(wish, { turn: hands.turn, tilt: hands.tilt });
		hands.read();
		const { x, y, z } = m.cam;
		step(m, wish, FRAME, i * FRAME, town);
		const over = Math.max(m.cam.y - height(m.cam.x, m.cam.z), 2);
		const now = [m.cam.x - x, m.cam.y - y, m.cam.z - z];
		if (last) jolt = Math.max(jolt, Math.hypot(...now.map((v, k) => v - last![k]!)) / over);
		if (y) last = now;
	}
	return jolt;
}

function standsAt(x: number, z: number, yaw = 0.4): Mover {
	const m = newMover({ x, z, zoom: 0, yaw, tilt: 0 });
	stand(m, x, height(x, z), z, yaw, 0);
	frames(m, new Hands(), 5);
	return m;
}
function hovers(x: number, z: number, zoom: number, yaw = 0.4): Mover {
	const m = newMover({ x, z, zoom, yaw, tilt: 0.3 });
	frames(m, new Hands(), 5);
	return m;
}

/** Pixels between a point of the city and the finger on it. */
function off(m: Mover, at: Grip['at'], x: number, y: number): number {
	const { yaw, pitch, fov } = m.cam;
	const [dx, dy, dz] = [at!.x - m.cam.x, at!.y - m.cam.y, at!.z - m.cam.z];
	const flat = dx * Math.sin(yaw) - dz * Math.cos(yaw);
	const deep = flat * Math.cos(pitch) + dy * Math.sin(pitch);
	const up = dy * Math.cos(pitch) - flat * Math.sin(pitch);
	// Pixels for a metre at that depth; both axes have the same.
	const k = 422 / Math.tan((fovOn(fov, ASPECT) * Math.PI) / 360) / deep;
	const across = dx * Math.cos(yaw) + dz * Math.sin(yaw);
	return Math.hypot(195 + across * k - x, 422 - up * k - y);
}

// One unbroken move.

test('a single pinch leads from the eyes to the skyline, and one back to the street', () => {
	const m = standsAt(10, 30);
	const f = fingers(false);
	f.down(1, 60, 500);
	f.down(2, 330, 330);
	const leap = frames(m, f.hands, 40, (i) => {
		f.wait(16.7);
		const k = Math.min(i / 32, 1) * 0.42;
		f.to(1, 60 + 270 * k, 500 - 170 * k);
		f.to(2, 330 - 270 * k, 330 + 170 * k);
		if (i === 33) f.up(1);
		if (i === 34) f.up(2);
	});
	const more = frames(m, f.hands, 120);
	expect(m.cam.y - height(m.cam.x, m.cam.z)).toBeGreaterThan(110);
	// It rises softly: never by more than a small part of its height in a frame.
	expect(Math.max(leap, more)).toBeLessThan(0.1);
	// The horizon is near the upper edge: one looks over the city, not only down on it.
	expect(m.cam.pitch).toBeGreaterThan(-0.75);
	f.down(1, 170, 440);
	f.down(2, 215, 410);
	const down = frames(m, f.hands, 40, (i) => {
		f.wait(16.7);
		const k = Math.min(i / 32, 1);
		f.to(1, 170 - 115 * k, 440 + 80 * k);
		f.to(2, 215 + 115 * k, 410 - 80 * k);
		if (i === 33) f.up(1);
		if (i === 34) f.up(2);
	});
	// The way down leads over a roof, and the last hand's breadth of it is the softest.
	const landed = frames(m, f.hands, 180);
	expect(m.view.zoom).toBe(0);
	expect(m.cam.y - m.walker.soft).toBeCloseTo(EYE, 1);
	expect(Math.max(down, landed)).toBeLessThan(0.35);
});

test('from a hundred places up between the houses and back down the eye passes none', () => {
	const inside: string[] = [];
	let seen = 0;
	const jolts = { up: 0, down: 0 };
	for (let k = 0; k < 130; k++) {
		const [x, z] = [((k * 37) % 160) * 10 - 800, ((k * 53) % 160) * 10 - 800];
		if (town.walls!.blocks(x, z, 0.6)) continue;
		const m = standsAt(x, z, k);
		const grip = { x: 195 + Math.sin(k) * 110, y: 460 - Math.cos(k * 3) * 200 };
		/** Two fingers that have just let go: the zoom runs on, and the city stays in their hold. */
		const passes = (to: 'up' | 'down') => {
			const hands = Object.assign(new Hands(), { grip: { ...grip }, fresh: true });
			m.aim = to === 'up' ? 0.66 : 0;
			let low = 0;
			for (let i = 0; i < 120; i += 2) {
				jolts[to] = Math.max(jolts[to], frames(m, hands, 2));
				const roof = town.walls!.roof(m.cam.x, m.cam.z);
				seen++;
				if (roof !== null && m.cam.y < roof) low++;
			}
			return low;
		};
		if (passes('up')) inside.push(`${x},${z}`);
		// On the way down one may brush an eave, never fly through a house.
		if (passes('down') > 4) inside.push(`${x},${z} down`);
	}
	expect(inside).toEqual([]);
	expect(seen).toBeGreaterThan(6000);
	expect(jolts.up).toBeLessThan(0.2);
	expect(jolts.down).toBeLessThan(0.3);
});

test('the point one touches stays under the finger: dragged, pinched, turned, slid', () => {
	for (const zoom of [0.5, 0.62, 0.8]) {
		const m = hovers(-60, 120, zoom);
		const f = fingers(true);
		f.down(1, 120, 520);
		let worst = 0;
		const held = (i: number, x: number, y: number) => {
			if (i > 3 && m.grip?.at && m.view.zoom > 0.44)
				worst = Math.max(worst, off(m, m.grip.at, x, y));
		};
		let [x, y] = [120, 520];
		for (let i = 0; i < 40; i++) {
			frames(m, f.hands, 1, () => {
				f.wait(16.7);
				x += 3;
				y -= 2;
				f.to(1, x, y);
			});
			held(i, x, y);
		}
		f.down(2, x + 60, y);
		for (let i = 0; i < 40; i++) {
			const a = i * 0.012;
			const r = 60 + i * 2;
			frames(m, f.hands, 1, () => {
				f.wait(16.7);
				f.to(2, x + Math.cos(a) * r, y + Math.sin(a) * r);
			});
			if (i > 12) held(i, x + (Math.cos(a) * r) / 2, y + (Math.sin(a) * r) / 2);
		}
		expect([zoom, worst < 2]).toEqual([zoom, true]);
	}
});

test('a flick towards the horizon glides out, and no faster than the finger was', () => {
	const [m, f] = [hovers(-60, 120, 0.66), fingers(true)];
	f.down(1, 200, 420);
	const went = Array.from({ length: 100 }, (_, i) => {
		const { x, z } = m.cam;
		frames(m, f.hands, 1, () => {
			f.wait(16.7);
			if (i < 8) f.to(1, 200, 420 - i * 16);
			if (i === 8) f.up(1);
		});
		return Math.hypot(m.cam.x - x, m.cam.z - z);
	});
	expect(Math.max(...went.slice(8)) / went[7]!).toBeLessThan(1.1);
	expect([went[20]! > 1, went[99]! < 0.05]).toEqual([true, true]);
});

// Landing.

test('two taps anywhere on the city lead to open ground, never into a wall or a river', () => {
	const wrong: string[] = [];
	let short = 0;
	for (let i = 0; i < 40; i++) {
		const [x, z] = [((i * 37) % 160) * 10 - 800, ((i * 53) % 160) * 10 - 800];
		const m = hovers(x, z, 0.5 + (i % 5) * 0.07, i);
		const f = fingers(true);
		for (let k = 0; k < 2; k++) {
			f.down(1, 60 + ((i * 71) % 270), 330 + ((i * 97) % 400));
			f.wait(50);
			f.up(1);
			f.wait(90);
		}
		const place = f.hands.place!;
		const under = touched(m.cam, (place.x / 390) * 2 - 1, 1 - (place.y / 844) * 2, ASPECT, town)!;
		const leap = frames(m, f.hands, 260);
		const w = m.walker;
		const where = `${i}: ${w.x.toFixed(0)}, ${w.z.toFixed(0)}`;
		if (m.view.zoom !== 0) wrong.push(`${where} did not land`);
		if (!town.space.free(w.x, w.y, w.z, GIRTH, 1.8)) wrong.push(`${where} in a wall`);
		if (town.walls!.blocks(w.x, w.z)) wrong.push(`${where} in a house`);
		if (inRiver(w.x, w.z)) wrong.push(`${where} in the river`);
		if (Math.hypot(w.x - under.x, w.z - under.z) > 60) wrong.push(`${where} far off`);
		if (leap > 0.4) wrong.push(`${where} leaps by ${leap.toFixed(2)}`);
		const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
		if (!town.space.free(w.x + sin * 4, w.y, w.z - cos * 4, 0.2, 1.8)) short++;
	}
	expect(wrong).toEqual([]);
	// Whoever lands looks along a way, not at a wall right before them.
	expect(short).toBeLessThan(4);
}, 60_000);

test('the button up shows the skyline and the place one has left, and leads there from a seat', () => {
	const m = standsAt(10, 30);
	rise(m, ASPECT, town);
	const leap = frames(m, new Hands(), 300);
	expect(leap).toBeLessThan(0.1);
	expect(m.flight).toBeNull();
	expect(m.cam.y - height(m.cam.x, m.cam.z)).toBeGreaterThan(120);
	const half = (fovOn(m.cam.fov, ASPECT) * Math.PI) / 360;
	expect(m.cam.pitch + half).toBeGreaterThan(0);
	// Where one stood lies in the lower half of the picture, a little below the middle.
	const down = Math.atan2(m.cam.y - height(10, 30), Math.hypot(m.cam.x - 10, m.cam.z - 30));
	const share = Math.tan(down + m.cam.pitch) / Math.tan(half);
	expect(share).toBeGreaterThan(0.15);
	expect(share).toBeLessThan(0.5);
});
