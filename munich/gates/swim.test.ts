// Swimming held to the river: the head stays over the water unless one dives, the body goes where
// the water goes, nothing solid is swum through, no weir is ever reached, and from everywhere in
// the city's water there is a way out within reach.
import { beforeAll, describe, expect, test } from 'bun:test';
import { piersOf } from '../bake/water/piers';
import { inBox, WORLD } from '../city/geo';
import { airFor } from '../engine/air';
import { inPlace } from '../engine/eisbach/plan';
import { newTraveller, type Town, travel, type Traveller } from '../engine/guest/travel';
import { Swim } from '../engine/guest/swim';
import { FLOATS, HAND, newSwimmer, swim, type Swimmer } from '../engine/guest/swim/swimmer';
import { carries, type Waters } from '../engine/guest/swim/waters';
import { SAYS } from '../engine/guest/swim/words';
import { behindRope, besideRope } from '../engine/guest/swim/weirs';
import { inLake } from '../engine/lake/seam';
import { BOX as LAKE, isWater } from '../engine/lake/place';
import { glide, stand } from '../engine/move/mover';
import type { Space } from '../engine/move/space';
import { newWish, type Wish } from '../engine/move/wish';
import { chance } from '../engine/people/random';
import { DAY, sunAt } from '../engine/sun';
import type { Sheet } from '../engine/water/sheet';
import { still, waterAt } from '../engine/water/surface';
import type { Season } from '../film/types';
import { riverside } from './riverbed';
import { Exits, type Heading } from './swim-exits';

const DT = 1 / 30;
/** Where a bank of the map is still a bank and not its edge. */
const INNER = { minX: -2700, minZ: -2250, maxX: 2700, maxZ: WORLD.maxZ - 54 };
let space: Space;
let sheet: Sheet;
let waters: Waters;
/** Rooms of the city before anybody comes: everybody who swims brings the river as one more. */
let rooms = 0;
const here = still();
const wishing = (some: Partial<Wish>): Wish => ({ ...newWish(), ...some });

beforeAll(() => {
	({ space, sheet, waters } = riverside());
	rooms = space.rooms.length;
}, 60_000);

/** Places every `every` metres in water in which a body floats. */
function places(every: number, deep = 0.7): [x: number, z: number][] {
	const out: [number, number][] = [];
	for (let z = WORLD.minZ + 30; z < WORLD.maxZ - 14; z += every)
		for (let x = -1400; x < 2700; x += every)
			if (waters.open(x, z) && (waterAt(x, z, 0, here)?.depth ?? 0) > deep) out.push([x, z]);
	return out;
}

const townFor = (season: Season = 'summer'): Town => ({
	...{ space, offers: [], yards: [] },
	air: airFor(season, 'clear', 13, sunAt(DAY[season], 13))
});

/** Somebody on their feet at a place, with the water plugged in as in the city. */
function person(x: number, z: number, yaw: number, season: Season = 'summer') {
	const t = newTraveller({ x, z, yaw, tilt: 0, zoom: 0 });
	const town = townFor(season);
	// Whoever swam before has gone home, or each step would ask a hundred rivers.
	space.rooms.length = rooms;
	const swims = new Swim(space, sheet);
	stand(t.m, x, waters.bed.floor(x, 99, z), z, yaw);
	glide(t.m, 0.01);
	let time = 0;
	const step = (some: Partial<Wish> = {}) => {
		time += DT;
		const wish = wishing(some);
		if (swims.step(t, wish, DT, time, town)) return;
		travel(t, swims.wish(t, wish), DT, time, town);
		swims.offers(t, time);
	};
	return { t, swims, town, step, now: () => time };
}

/** Lets somebody go from a place for some seconds; `each` sees every step. */
function goes(
	s: Swimmer,
	seconds: number,
	wish: (time: number) => Wish,
	each: (time: number) => void
): void {
	for (let time = 0; time < seconds; time += DT) {
		swim(s, wish(time), DT, time, waters);
		each(time);
	}
}

describe('the body in the water', () => {
	test('the head stays over the water, and a diver between surface and bed', () => {
		let [least, most, buried, steps] = [9, 0, 9, 0];
		places(41).forEach(([x, z], k) => {
			const s = newSwimmer(x, z, chance(k, 1) * 6);
			const dives = k % 3 === 0;
			const roams = (time: number) =>
				wishing({
					ahead: chance(k, Math.floor(time / 3)) * 2 - 0.6,
					side: chance(k, Math.floor(time / 4) + 90) - 0.5,
					turn: (chance(k, Math.floor(time / 2) + 50) - 0.5) * 0.05,
					fast: k % 2,
					act: dives && time < DT
				});
			goes(s, 14, roams, (time) => {
				const w = waterAt(s.x, s.z, time, here);
				expect(w).not.toBeNull();
				const over = s.eye - w!.level;
				steps++;
				if (s.under > 0) buried = Math.min(buried, over + w!.depth);
				else if (!s.rising) {
					least = Math.min(least, over);
					most = Math.max(most, over);
				}
			});
		});
		expect(steps).toBeGreaterThan(50_000);
		expect(least).toBeGreaterThan(0.04);
		expect(most).toBeLessThan(HAND + 0.2);
		expect(buried).toBeGreaterThan(0.12);
	}, 60_000);

	test('whoever does nothing goes exactly where the water goes', () => {
		let n = 0;
		for (const [x, z] of places(24, 0.9)) {
			const s = newSwimmer(x, z, 0);
			const touched = { any: false };
			goes(
				s,
				5,
				() => newWish(),
				// A rope before a weir holds one back, as it should.
				() => (touched.any ||= s.held || s.rope !== null)
			);
			const w = waterAt(s.x, s.z, 5, here);
			if (touched.any || !w || Math.hypot(w.flowX, w.flowZ) < 0.2) continue;
			n++;
			// Before the end of the map the water lets go of whoever it carries.
			const along = carries(s.x, s.z);
			const off = Math.hypot(s.vx - w.flowX * along, s.vz - w.flowZ * along);
			expect(off).toBeLessThan(0.1 + Math.hypot(w.flowX, w.flowZ) * 0.12);
		}
		expect(n).toBeGreaterThan(200);
	}, 60_000);
});

describe('the body against the water', () => {
	test('nobody swims up the main current, and in the lake one gets along', () => {
		let [lost, all] = [0, 0];
		for (const [x, z] of places(18, 0.9)) {
			const w = waterAt(x, z, 0, here)!;
			const run = Math.hypot(w.flowX, w.flowZ);
			if (run < 1.3 || run > 2.5) continue;
			const [ux, uz] = [w.flowX / run, w.flowZ / run];
			const s = newSwimmer(x, z, Math.atan2(-ux, uz));
			goes(
				s,
				6,
				() => wishing({ ahead: 1 }),
				() => {}
			);
			all++;
			if ((s.x - x) * ux + (s.z - z) * uz > -0.3) lost++;
		}
		expect(all).toBeGreaterThan(60);
		expect(lost / all).toBeGreaterThan(0.95);
		const pace = (fast: number) => {
			const s = newSwimmer(1545, -2560, 0);
			goes(
				s,
				20,
				() => wishing({ ahead: 1, fast }),
				() => {}
			);
			return Math.hypot(s.x - 1545, s.z + 2560) / 20;
		};
		expect(pace(0)).toBeGreaterThan(0.8);
		expect(pace(0)).toBeLessThan(1);
		expect(pace(1)).toBeGreaterThan(pace(0) * 1.3);
		expect(pace(1)).toBeLessThan(1.8);
	});

	test('nobody goes through a pier, a wall, a bank or a weir', () => {
		const piers = piersOf();
		let [inside, past, steps] = [0, 0, 0];
		places(23).forEach(([x, z], k) => {
			if (behindRope(waters.ropes, x, z)) return;
			const s = newSwimmer(x, z, chance(k, 7) * 6.3);
			// Whoever swims up to the foot of a weir from below crosses no rope: see further down.
			const above = waters.ropes.map((r) => besideRope(r, x, z)[1] > 0);
			goes(
				s,
				40,
				() => wishing({ ahead: k % 2, fast: 1 }),
				() => {
					steps++;
					for (const { at, along, half, long } of piers) {
						const [dx, dz] = [s.x - at[0], s.z - at[1]];
						const u = Math.abs(dx * along[0] + dz * along[1]);
						const v = Math.abs(dx * along[1] - dz * along[0]);
						if (u < long / 2 && v < half) inside++;
					}
					if (!waterAt(s.x, s.z, 0, here)) inside++;
					const rope = behindRope(waters.ropes, s.x, s.z);
					if (rope && above[waters.ropes.indexOf(rope)]) past++;
				}
			);
		});
		expect(steps).toBeGreaterThan(500_000);
		expect(inside).toBe(0);
		expect(past).toBe(0);
	}, 100_000);
});

test('every fall that could hold a body lies behind a rope', () => {
	const open: string[] = [];
	let falls = 0;
	for (const [x, z] of places(3, 0.5)) {
		const w = waterAt(x, z, 0, here)!;
		const run = Math.hypot(w.flowX, w.flowZ);
		if (inPlace(x, z) || run < 0.2) continue;
		const { level } = w;
		const [ux, uz] = [(w.flowX / run) * 3, (w.flowZ / run) * 3];
		const below = waterAt(x + ux, z + uz, 0, here);
		if (!below || level - below.level < 0.6) continue;
		falls++;
		if (!behindRope(waters.ropes, x, z) && !behindRope(waters.ropes, x + ux, z + uz))
			open.push(`${x},${z} falls ${(level - below.level).toFixed(2)} m`);
	}
	expect(falls).toBeGreaterThan(5);
	expect(open).toEqual([]);
}, 60_000);

test('from everywhere in the water a way out lies within reach of the drift', () => {
	const exits = new Exits(waters);
	const caught: string[] = [];
	const all = places(14);
	for (const [x, z] of all) {
		if (behindRope(waters.ropes, x, z)) continue;
		const s = newSwimmer(x, z, 0);
		let out = false;
		let [round, turned, bumps] = [0, 1, 0];
		let to: Heading | null = null;
		for (let time = 0; time < 240 && !out; time += 0.1) {
			// Whoever swims into a pier goes round it: the other way the next time, and further.
			if (s.held && round <= 0) [round, turned] = [4 + 3 * bumps++, -turned];
			round -= 0.1;
			// Every half second towards the nearest way out down the river, as somebody would.
			if (Math.round(time * 10) % 5 === 0) {
				to = exits.wayOut(s.x, s.z, to);
				if (to) s.yaw = Math.atan2(to.x - s.x, -(to.z - s.z)) + (round > 0 ? turned * 1.4 : 0);
			}
			swim(s, wishing({ ahead: 1, fast: 1 }), 0.1, time, waters);
			out = waters.leaves(s.x, s.z, time) !== null;
		}
		if (!out) caught.push(`${x},${z}`);
	}
	expect(all.length).toBeGreaterThan(1200);
	expect(caught).toEqual([]);
}, 200_000);

/** Places on dry gravel or turf from which one walks into the river, facing it. */
function shores(every: number): [x: number, z: number, yaw: number][] {
	const out: [number, number, number][] = [];
	const { ringSizes, ringPoints } = sheet.arrays as Record<string, ArrayLike<number>>;
	let [first, run] = [0, 0];
	for (let r = 0; r < ringSizes!.length; first += ringSizes![r++]!)
		for (let i = 0; i + 1 < ringSizes![r]!; i++) {
			const at = (k: number) => ringPoints![(first + i) * 2 + k]! / 100;
			const [dx, dz] = [at(2) - at(0), at(3) - at(1)];
			run += Math.hypot(dx, dz);
			if (run < every || !inBox(at(0), at(1), INNER)) continue;
			run = 0;
			for (const yaw of [Math.atan2(dz, dx), Math.atan2(-dz, -dx)]) {
				const [x, z] = [at(0) - Math.sin(yaw) * 1.5, at(1) + Math.cos(yaw) * 1.5];
				const y = waters.bed.over(x, z);
				if (waters.bed.mine(x, z) || inLake(x, z) || inPlace(x, z)) continue;
				if (space.free(x, y, z, 0.3, 1.8)) out.push([x, z, yaw]);
			}
		}
	return out;
}

const deep = (t: Traveller) => waterAt(t.m.cam.x, t.m.cam.z, 0, here)?.depth ?? 0;
/**
 * A free place on the lake's west bank, looking over the water: over forty metres of it, for
 * the brooks beside the lake are water too, and one wades through them.
 */
function lakeside(): [number, number, number] {
	const wide = (x: number, z: number) => [5, 10, 20, 30, 40].every((far) => isWater(x + far, z));
	for (let z = LAKE.minZ + 150; z < LAKE.maxZ - 150; z += 5)
		for (let x = LAKE.minX + 20; x < LAKE.maxX; x += 0.5)
			if (isWater(x, z)) {
				if (wide(x, z) && space.free(x - 2, waters.bed.floor(x - 2, 99, z), z, 0.3, 1.8))
					return [x - 2, z, Math.PI / 2];
				break;
			}
	throw new Error('no bank');
}

describe('in and out', () => {
	test('one wades in slower and slower, floats, and stands again where it is shallow', () => {
		let [swam, waded, slow, fast] = [0, 0, 0, 0];
		for (const [x, z, yaw] of shores(90)) {
			const { t, swims, step, now } = person(x, z, yaw);
			let was = [x, z];
			let floated = false;
			for (let k = 0; k < 900 && !floated; k++) {
				step({ ahead: 1 });
				const { x: px, y, z: pz } = t.m.walker;
				const w = waterAt(px, pz, now(), here);
				if (swims.on) floated = true;
				else if (w && !waters.bed.carried(px, y, pz)) {
					const deep = w.level - y;
					const pace = Math.hypot(px - was[0]!, pz - was[1]!) / DT;
					const run = Math.hypot(w.flowX, w.flowZ);
					expect(deep).toBeLessThan(FLOATS + 0.35);
					// Nobody walks on the water, and nobody hangs over the bed.
					expect(y).toBeLessThan(w.level + 0.4);
					if (deep > 0.7 && run < 0.4) slow = Math.max(slow, pace);
					if (deep > 0.1) waded++;
				} else fast = Math.max(fast, Math.hypot(px - was[0]!, pz - was[1]!) / DT);
				was = [px, pz];
			}
			if (floated) swam++;
		}
		expect(swam).toBeGreaterThan(20);
		expect(waded).toBeGreaterThan(2000);
		expect(fast).toBeGreaterThan(1.4);
		expect(slow).toBeLessThan(0.9);
	}, 100_000);

	test('a ladder or a low kerb leads to a place where one stands free', () => {
		expect(waters.ladders.length).toBeGreaterThan(40);
		for (const { x, z, outX, outZ, top, level, back } of waters.ladders) {
			const [bx, bz] = [x - outX * back, z - outZ * back];
			expect(space.free(bx, top, bz, 0.29, 1.8)).toBe(true);
			expect(waterAt(bx, bz, 0, here)).toBeNull();
			expect(top - level).toBeGreaterThan(0.4);
			expect(waterAt(x + outX, z + outZ, 0, here)).not.toBeNull();
		}
	});

	test('one jumps in only where it is deep, and never more than three metres', () => {
		let jumps = 0;
		for (const [x, z, yaw] of shores(35)) {
			const { t, swims, step, now } = person(x, z, yaw);
			for (let k = 0; k < 60 && t.say.line !== SAYS.jump; k++) step({ ahead: 0.5 });
			if (t.say.line !== SAYS.jump || swims.on) continue;
			jumps++;
			const from = t.m.walker.y;
			step({ act: true });
			expect(Boolean(swims.on)).toBe(true);
			for (let k = 0; k < 120; k++) step();
			const { cam } = t.m;
			const w = waterAt(cam.x, cam.z, now(), here)!;
			expect(from - w.level).toBeLessThan(3.2);
			expect(Boolean(swims.on)).toBe(true);
			expect(cam.y).toBeGreaterThan(w.level + 0.03);
		}
		expect(jumps).toBeGreaterThan(20);
	}, 100_000);
});

describe('under the water and out of the cold', () => {
	test('one key dives and comes up again; the breath ends by itself', () => {
		const { t, swims, step, now } = person(...lakeside());
		for (let k = 0; k < 1500 && !(swims.on && deep(t) > 1.6); k++) step({ ahead: 1 });
		expect(swims.on).toBe(true);
		step({ act: true });
		for (let k = 0; k < 60; k++) step();
		expect(t.m.cam.y).toBeLessThan(waterAt(t.m.cam.x, t.m.cam.z, now(), here)!.level - 0.3);
		for (let k = 0; k < 30 * 20; k++) step();
		expect(t.m.cam.y).toBeGreaterThan(waterAt(t.m.cam.x, t.m.cam.z, now(), here)!.level);
	});

	test('in winter the cold sends one out, on to dry land', () => {
		const [x, z, yaw] = lakeside();
		const { t, swims, step } = person(x, z, yaw, 'winter');
		let swam = false;
		for (let k = 0; k < 30 * 100; k++) {
			step({ ahead: swam ? 0 : 1 });
			swam ||= swims.on;
		}
		expect(swam).toBe(true);
		expect(swims.on).toBe(false);
		expect(waterAt(t.m.walker.x, t.m.walker.z, 0, here)).toBeNull();
	});
});
