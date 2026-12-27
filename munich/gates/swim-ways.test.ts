// The ways of a swimmer beyond the strokes: the sky stays over whoever wades or swims, a wall says
// why nobody jumps there and where a ladder is, the ladder leads down as well as up, and whoever
// asks to be taken to a swim stands at a bank from which one walks in.
import { beforeAll, describe, expect, test } from 'bun:test';
import { airFor } from '../engine/air';
import { Swim } from '../engine/guest/swim';
import { dugOut } from '../engine/guest/swim/bed';
import { SHORES, shoreFor } from '../engine/guest/swim/shores';
import type { Waters } from '../engine/guest/swim/waters';
import { behindRope } from '../engine/guest/swim/weirs';
import { SAYS } from '../engine/guest/swim/words';
import { newTraveller, type Town, travel } from '../engine/guest/travel';
import { inLake } from '../engine/lake/seam';
import { glide, stand } from '../engine/move/mover';
import type { Space } from '../engine/move/space';
import { EYE } from '../engine/move/walk';
import { newWish, type Wish } from '../engine/move/wish';
import { DECKS, onDeck, onMapAt } from '../engine/riverside/decks';
import { DAY, sunAt } from '../engine/sun';
import { readWays } from '../engine/under/data';
import { spot } from '../engine/under/line';
import type { Sheet } from '../engine/water/sheet';
import { still, waterAt } from '../engine/water/surface';
import { asset } from './read';
import { riverside } from './riverbed';
import { Pilot } from './swim-pilot';

const DT = 1 / 30;
let space: Space;
let sheet: Sheet;
let waters: Waters;
/** Rooms of the city before anybody comes: everybody who swims brings the river as one more. */
let rooms = 0;
const here = still();

beforeAll(() => {
	({ space, sheet, waters } = riverside());
	rooms = space.rooms.length;
}, 60_000);

/** Somebody on their feet at a place, with the water plugged in as in the city. */
function person(x: number, z: number, yaw: number) {
	const t = newTraveller({ x, z, yaw, tilt: 0, zoom: 0 });
	const air = airFor('summer', 'clear', 13, sunAt(DAY.summer, 13));
	const town: Town = { space, offers: [], yards: [], air };
	space.rooms.length = rooms;
	const swims = new Swim(space, sheet);
	stand(t.m, x, waters.bed.floor(x, 99, z), z, yaw);
	glide(t.m, 0.01);
	let time = 0;
	const step = (some: Partial<Wish> = {}) => {
		time += DT;
		const wish = { ...newWish(), ...some };
		if (swims.step(t, wish, DT, time, town)) return;
		travel(t, swims.wish(t, wish), DT, time, town);
		swims.offers(t, time);
	};
	return { t, swims, step };
}

/** Places on top of the banks every so many metres, with the way to the water. */
function edges(every: number): [x: number, z: number, yaw: number, up: number][] {
	const out: [number, number, number, number][] = [];
	const { ringSizes, ringPoints } = sheet.arrays as Record<string, ArrayLike<number>>;
	let [first, run] = [0, 0];
	for (let r = 0; r < ringSizes!.length; first += ringSizes![r++]!)
		for (let i = 0; i + 1 < ringSizes![r]!; i++) {
			const at = (k: number) => ringPoints![(first + i) * 2 + k]! / 100;
			const [dx, dz] = [at(2) - at(0), at(3) - at(1)];
			run += Math.hypot(dx, dz);
			if (run < every || Math.abs(at(1)) > 2250 || Math.abs(at(0)) > 2700) continue;
			for (const yaw of [Math.atan2(dz, dx), Math.atan2(-dz, -dx)]) {
				const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
				const [x, z] = [at(0) - sin * 1.6, at(1) + cos * 1.6];
				const w = waterAt(at(0) + sin, at(1) - cos, 0, here);
				if (!w || waters.bed.mine(x, z) || inLake(x, z)) continue;
				// Where the water goes in under a bridge, one looks along the bridge and not down a wall.
				if (onDeck(at(0) + sin, at(1) - cos)) continue;
				const y = waters.bed.over(x, z);
				if (!space.free(x, y, z, 0.3, 1.8)) continue;
				out.push([x, z, yaw, y - w.level]);
				run = 0;
			}
		}
	return out;
}

test('whoever wades, swims, dives or stands under a bridge is not in the underground', () => {
	const parts: object[] = [{}];
	const open = dugOut(space.height, parts);
	const [x0, z0] = [0, 40];
	expect(open(x0, z0)).toBe(space.height(x0, z0));
	parts.push({ sheet });
	let [buried, was, n] = [0, 0, 0];
	for (let z = -2530; z < 2290; z += 7)
		for (let x = -1400; x < 2700; x += 7) {
			const w = waterAt(x, z, 0, here);
			if (!w || inLake(x, z)) continue;
			n++;
			// The eyes of a diver close to the bed: engine/under/index.ts begins 1.2 m below.
			const eye = w.level - w.depth + 0.16;
			if (eye < open(x, z) - 1.2) buried++;
			if (eye < space.height(x, z) - 1.2) was++;
		}
	expect(n).toBeGreaterThan(3000);
	expect(was / n).toBeGreaterThan(0.4);
	expect(buried).toBe(0);
	// On the gravel under a bridge, too.
	for (const d of DECKS)
		for (let s = 0.1; s < 1; s += 0.1) {
			const long = Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]);
			const [x, z] = onMapAt(d, long * s, 0);
			expect(waters.bed.ground(x, z) + EYE).toBeGreaterThan(open(x, z) - 1.2);
		}
});

test('every tunnel passes under the bed of the river, vault and all', () => {
	const ways = readWays(asset('under') as never);
	const at = spot();
	const least = new Map<string, number>();
	for (const { name, line } of ways.tracks)
		for (let s = 0; s < line.length; s += 4) {
			line.read(s, at);
			if ((waterAt(at.x, at.z, 0, here)?.depth ?? 0) < 0.3) continue;
			const over = waters.bed.ground(at.x, at.z) - at.y;
			least.set(name, Math.min(least.get(name) ?? Infinity, over));
		}
	expect(least.size).toBeGreaterThan(5);
	// Five metres from the rail to the vault, and earth over it.
	expect([...least].filter(([, over]) => over < 6)).toEqual([]);
});

describe('at a wall', () => {
	test('a ladder leads down into the water, and nobody lets go inside a stone', () => {
		let climbed = 0;
		for (const l of waters.ladders) {
			if (l.top - l.level < 1.3) continue;
			const [x, z] = [l.x - l.outX * l.back, l.z - l.outZ * l.back];
			const { t, swims, step } = person(x, z, Math.atan2(l.outX, -l.outZ));
			for (let k = 0; k < 20; k++) step();
			if (t.say.line === SAYS.jump) continue;
			if (behindRope(waters.ropes, l.x + l.outX, l.z + l.outZ)) continue;
			expect(t.say.line).toBe(SAYS.down);
			step({ act: true });
			if (!swims.move) continue;
			for (let k = 0; k < 300 && (swims.move || !k); k++) step();
			climbed++;
			const { cam } = t.m;
			const w = waterAt(cam.x, cam.z, 0, here);
			expect(w).not.toBeNull();
			expect(cam.y).toBeGreaterThan(w!.level + 0.03);
			expect(cam.y).toBeLessThan(w!.level + 1.75);
			expect(waters.open(cam.x, cam.z)).toBe(true);
		}
		expect(climbed).toBeGreaterThan(30);
	}, 60_000);

	test('nobody stands on top of one without a word', () => {
		const dumb: string[] = [];
		let walls = 0;
		for (const [x, z, yaw, up] of edges(45)) {
			if (up < 3.05 || up > 9) continue;
			const { t, swims, step } = person(x, z, yaw);
			let said = false;
			for (let k = 0; k < 150 && !said; k++) {
				step({ ahead: 0.6 });
				said = swims.on || !!t.say.line || swims.tells !== '';
			}
			walls++;
			if (!said) dumb.push(`${x.toFixed(0)},${z.toFixed(0)} up ${up.toFixed(1)}`);
		}
		expect(walls).toBeGreaterThan(30);
		expect(dumb).toEqual([]);
	}, 60_000);
});

test('whoever is taken to a swim walks straight in', () => {
	expect(SHORES.length).toBeGreaterThan(4);
	const dry: string[] = [];
	for (const s of SHORES) {
		const at = shoreFor(waters, space, s)!;
		expect(at).toMatchObject(s);
		const { swims, step } = person(at.x, at.z, at.yaw);
		let k = 0;
		while (k < 30 * 40 && !swims.on) {
			step({ ahead: 1 });
			k++;
		}
		if (!swims.on) dry.push(`${s.x},${s.z}`);
	}
	expect(dry).toEqual([]);
});

test('a swimmer in vain against the river hears what helps', () => {
	let told = 0;
	let tried = 0;
	for (let z = 2200; z > 1300; z -= 60)
		for (let x = -1300; x < 200; x += 9) {
			const w = waterAt(x, z, 0, here);
			if (!w || w.depth < 1.3 || Math.hypot(w.flowX, w.flowZ) < 1 || !waters.open(x, z)) continue;
			const { swims, step } = person(x, z, Math.atan2(-w.flowX, w.flowZ));
			const heard = new Set<string>();
			for (let k = 0; k < 30 * 12; k++) {
				step({ ahead: 1 });
				heard.add(swims.tells);
			}
			tried++;
			if (heard.has(SAYS.strong)) told++;
			break;
		}
	expect(tried).toBeGreaterThan(5);
	expect(told / tried).toBeGreaterThan(0.6);
});

test('nowhere is a piece of water without a way on to dry land', () => {
	const pilot = new Pilot(waters, { minX: -1420, minZ: -2900, maxX: 2800, maxZ: 2300 });
	const shut: string[] = [];
	let all = 0;
	for (let z = -2530; z < 2290; z += 7)
		for (let x = -1400; x < 2700; x += 7) {
			if (!waters.open(x, z) || (waterAt(x, z, 0, here)?.depth ?? 0) < 0.3) continue;
			all++;
			if (behindRope(waters.ropes, x, z) || pilot.time(x, z) < 420) continue;
			shut.push(`${x},${z}`);
		}
	expect(all).toBeGreaterThan(5000);
	expect(shut).toEqual([]);
}, 200_000);
