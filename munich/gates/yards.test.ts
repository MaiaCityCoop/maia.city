// Every inner courtyard can be walked into: the city is flooded from the street through the same
// outlines the walker is stopped by, after the ways through the houses are cut.
import { expect, test } from 'bun:test';
import { type Pt, WORLD } from '../city/geo';
import { type Outline, Walls } from '../city/outlines';
import { Picture, STREET } from '../bake/ways/picture';
import { isChurch, untouched } from '../bake/ways/town';
import { readHouses } from '../engine/facades/houses';
import { openPassages, WAYS } from '../engine/landmarks/passages';
import { Space } from '../engine/move/space';
import { GIRTH, TALL } from '../engine/move/walk';
import type { Baked } from '../engine/parts';
import {
	ceilingAt,
	floorAt,
	gateAt,
	onWay,
	placeIn,
	RAMP,
	STEP,
	type WayIn,
	waysIn,
	yardsIn
} from '../engine/yards/plan';
import { asset, ground, outlines } from './read';

const MINUTES = 240_000;
/** Square metres from which an open place between houses is a yard, not a light well. */
const YARD = 25;
const height = ground();
const { arrays } = asset('buildings');
const ways = waysIn(arrays, height);
const yards = yardsIn(arrays);
const { list } = outlines();
const models = untouched(list);
openPassages(list);
const walls = new Walls(list);

const name = (w: WayIn) => `way ${w.id} at ${w.from.map(Math.round).join(' ')}`;
const steps = (w: WayIn, by = 0.25) =>
	Array.from({ length: Math.ceil(w.length / by) + 1 }, (_, k) => Math.min(k * by, w.length));

/** The two courts of the Deutsches Museum: its model roofs them with glass, they are halls. */
const ROOFED: readonly Pt[] = [
	[666, 750],
	[697, 731]
];
const roofed = ([x, z]: Pt) => ROOFED.some(([u, v]) => Math.hypot(u - x, v - z) < 32);
const near = ({ ring }: Outline, x: number, z: number) =>
	Math.abs(ring[0]![0] - x) < 200 && Math.abs(ring[0]![1] - z) < 200;

test(
	'every yard of 25 m2 or more is reached from the street',
	() => {
		const picture = new Picture(WORLD);
		// A house that a model replaces keeps its courts as holes where nobody has told of a way in.
		for (const o of list) if (o.bottom < 2) picture.house([o.ring, ...(o.holes ?? [])]);
		picture.flood();
		const shut = picture.places.filter(({ id, whole }) => id !== STREET && whole >= YARD);
		expect(yards.length).toBeGreaterThan(1200);
		expect(
			shut.filter(({ at }) => !roofed(at)).map(({ at, whole }) => `${at.join(' ')}: ${whole} m2`)
		).toEqual([]);
	},
	MINUTES
);

test('the six courts of the Neues Rathaus are entered from Marienplatz', () => {
	const box = { minX: -60, minZ: -140, maxX: 140, maxZ: 60 };
	const picture = new Picture(box);
	for (const o of list) if (o.bottom < 2 && near(o, 20, -40)) picture.house([o.ring]);
	picture.flood();
	const courts: Pt[] = [
		[8, -40],
		[57, -41],
		[70, -58],
		[31, -72],
		[43, -14.5],
		[57, -10]
	];
	expect(picture.at(10, 12)).toBeGreaterThan(0);
	expect(courts.map((at) => picture.at(...at))).toEqual(courts.map(() => picture.at(10, 12)));
});

/** Metres in from the pavement at which a body stops on its way through a house, or null. */
const stopsAt = (space: Space, { from, to }: { from: Pt; to: Pt }): number | null => {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	for (let t = -1; t <= length + 1; t += 0.25) {
		const k = t / length;
		const [x, z] = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
		if (!space.free(x, height(x, z), z, GIRTH, TALL)) return t;
	}
	return null;
};

test('both houses of the Rondell on Karlsplatz are open as far as one sees through them', () => {
	const files = ['ground', 'buildings', 'props', 'streets'].map((n) => [n, asset(n)]);
	const space = new Space(height, list, Object.fromEntries(files) as Baked);
	const [north, south] = [WAYS['Rondell Nord'] ?? [], WAYS['Rondell Süd'] ?? []];
	expect([north.length, south.length]).toEqual([2, 1]);
	expect([...north, ...south].map((w) => stopsAt(space, w))).toEqual([null, null, null]);
	const box = { minX: -780, minZ: -360, maxX: -560, maxZ: -80 };
	const picture = new Picture(box);
	for (const o of list)
		if (o.bottom < 2 && near(o, -670, -230)) picture.house([o.ring, ...(o.holes ?? [])]);
	picture.flood();
	const courts: Pt[] = [
		[-656, -251],
		[-638, -271]
	];
	expect(courts.map((at) => picture.at(...at))).toEqual([STREET, STREET]);
}, 60_000);

test('a person has half a metre to spare on both sides all the way through', () => {
	const tight: string[] = [];
	for (const w of ways)
		for (let t = -1; t <= w.length + 1; t += 0.25)
			if ([-0.8, -0.4, 0, 0.4, 0.8].some((s) => walls.blocks(...placeIn(w, t, s), 0))) {
				tight.push(`${name(w)}, ${t} m in`);
				break;
			}
	expect(tight).toEqual([]);
}, 60_000);

test('every way is wide, high and level enough', () => {
	const wrong: string[] = [];
	for (const w of ways) {
		if (w.wide < 2.2 || w.wide > 3.7) wrong.push(`${name(w)} is ${w.wide} m wide`);
		if (w.high < 2.6 || w.high > 4.5) wrong.push(`${name(w)} is ${w.high} m high`);
		// Under the shoulders of a vault nobody has to stoop either.
		if (ceilingAt(w, w.wide * 0.4) - Math.max(w.low, w.far) < 2.1) wrong.push(`${name(w)} is low`);
		const rise = Math.abs(w.far - w.low);
		if (w.steps ? rise / w.steps > STEP + 1e-6 : rise > w.length * RAMP + 1e-6)
			wrong.push(`${name(w)} climbs ${rise.toFixed(2)} m in ${w.length.toFixed(1)} m`);
		for (const t of steps(w))
			if (!w.steps && Math.abs(floorAt(w, t) - height(...placeIn(w, t, 0))) > 0.12) {
				wrong.push(`${name(w)}: its floor leaves the ground`);
				break;
			}
	}
	expect(wrong).toEqual([]);
});

test('no way cuts a landmark, a church, a neighbour or another way', () => {
	const houses = new Map(readHouses(arrays).map((h) => [h.i, h]));
	const wrong: string[] = [];
	const gates = Object.values(WAYS).flat();
	for (const w of ways) {
		for (const i of w.houses)
			if (models.has(i) || isChurch(houses.get(i)!)) wrong.push(`${name(w)} cuts ${i}`);
		for (const mouth of [w.outer, w.inner]) {
			const s = houses.get(mouth.house)!.rings.flat()[mouth.stretch]!;
			if (s.facing === 'joined') wrong.push(`${name(w)} opens onto a neighbour's wall`);
			if (mouth.u < 0 || mouth.u > s.length + 0.01) wrong.push(`${name(w)} misses its wall`);
		}
		for (const o of ways) {
			if (o.id >= w.id || Math.hypot(o.from[0] - w.from[0], o.from[1] - w.from[1]) > 90) continue;
			const room = (o.wide + w.wide) / 2;
			const meets = steps(w).some((t) => {
				const [along, across] = onWay(o, ...placeIn(w, t, 0));
				return along > 0 && along < o.length && Math.abs(across) < room;
			});
			if (meets) wrong.push(`${name(w)} runs into ${name(o)}`);
		}
		for (const { from } of gates)
			if (Math.hypot(from[0] - w.from[0], from[1] - w.from[1]) < 4)
				wrong.push(`${name(w)} stands in a city gate`);
	}
	expect(wrong).toEqual([]);
});

test('no way leads over a stair', () => {
	const { meta, arrays: map } = asset<{ kinds: string[] }>('streets');
	const [info, points] = [map.info!, map.points!];
	const wrong: string[] = [];
	for (let at = 0, p = 0; at < info.length; p += info[at + 4]!, at += 5) {
		if (meta.kinds[info[at]!] !== 'steps') continue;
		for (let k = 0; k < info[at + 4]!; k++) {
			const [x, z] = [points[(p + k) * 2]! / 100, points[(p + k) * 2 + 1]! / 100];
			for (const w of ways) {
				const [along, across] = onWay(w, x, z);
				if (along > -1 && along < w.length + 1 && Math.abs(across) < w.wide / 2)
					wrong.push(`${name(w)} on the stair at ${x} ${z}`);
			}
		}
	}
	expect(wrong).toEqual([]);
});

test('behind every yard but the first stands the one it is entered from', () => {
	const by = new Map(yards.map((y) => [y.id, y]));
	for (const w of ways) {
		const yard = by.get(w.yard)!;
		expect(yard.way).toBe(w.id);
		if (w.depth === 1) expect(w.parent).toBe(STREET);
		else expect(by.get(w.parent)!.depth).toBe(w.depth - 1);
	}
});

test('gates stand open by day, half of them at night, and all for who comes near', () => {
	const share = (hour: number, near?: number) =>
		ways.filter((w) => gateAt(w, hour, near) > 0.9).length / ways.length;
	expect(share(12)).toBeGreaterThan(0.93);
	expect(share(2)).toBeGreaterThan(0.4);
	expect(share(2)).toBeLessThan(0.6);
	expect(share(2, 2)).toBe(1);
});

test('over a gateway the house still stands', () => {
	const open = ways.filter((w) => walls.roof(...placeIn(w, w.length / 2, 0)) === null).map(name);
	expect(open).toEqual([]);
});

test('the walker fits through every way, past the trees and posts before it, and no roof is open', () => {
	const files = ['ground', 'buildings', 'props', 'streets'].map((n) => [n, asset(n)]);
	const space = new Space(height, list, Object.fromEntries(files) as Baked);
	const wrong: string[] = [];
	for (const w of ways) {
		const free = (t: number, s: number, up = 0) => {
			const [x, z] = placeIn(w, t, s);
			return space.free(x, floorAt(w, t) + up, z, GIRTH, TALL);
		};
		// The plan keeps two metres free before a mouth; a body in the middle of them needs its girth.
		for (let t = -1.5; t <= w.length + 1.5; t += 0.25)
			if (![0, -0.4, 0.4, -0.75, 0.75].some((s) => free(t, s))) {
				wrong.push(`${name(w)} is blocked ${t} m in`);
				break;
			}
		if (free(w.length / 2, 0, w.high - 0.5)) wrong.push(`${name(w)} has no ceiling`);
	}
	expect(wrong).toEqual([]);
}, 240_000);
