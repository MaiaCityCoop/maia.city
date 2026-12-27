// Whoever walks comes into every yard and out again, and whoever lives there is seen there: the
// walker's own step function on the city's own walls, trees and posts, without a picture.
import { beforeAll, describe, expect, test } from 'bun:test';
import type { Pt } from '../city/geo';
import { type Outline, Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import type { Town } from '../engine/guest/travel';
import { Trial } from '../engine/guest/trial';
import { openPassages } from '../engine/landmarks/passages';
import { Space } from '../engine/move/space';
import { EYE, GIRTH, standing, TALL, walk } from '../engine/move/walk';
import { newWish } from '../engine/move/wish';
import type { Baked } from '../engine/parts';
import { crowdAt, type Person, SCENES } from '../engine/people/crowd';
import type { Loop, Ways } from '../engine/people/loops';
import { chance } from '../engine/people/random';
import { inBlocks, People } from '../engine/people/table';
import { DAY, sunAt } from '../engine/sun';
import { type Life, yardLife } from '../engine/yards/life';
import { BEHIND } from '../engine/yards/life/errands';
import { BURNS, burnsAt, homeEvery } from '../engine/yards/life/light';
import { beforeYard, fromStreet } from '../engine/yards/life/mouth';
import { wayOver } from '../engine/yards/life/route';
import { Led } from '../engine/yards/life/walk';
import {
	floorAt,
	onWay,
	placeIn,
	type WayIn,
	waysIn,
	type Yard,
	yardsIn
} from '../engine/yards/plan';
import { asset, ground, outlines } from './read';

const MINUTES = 240_000;
const height = ground();
const { arrays } = asset('buildings');
const ways = waysIn(arrays, height);
const yards = new Map(yardsIn(arrays).map((y) => [y.id, y]));
let list: Outline[];
let walls: Walls;
let space: Space;
beforeAll(() => {
	list = outlines().list;
	openPassages(list);
	walls = new Walls(list);
	const files = ['ground', 'buildings', 'props', 'streets'].map((n) => [n, asset(n)]);
	space = new Space(height, list, Object.fromEntries(files) as Baked);
}, 90_000);

const name = (w: WayIn) =>
	`way ${w.id} (${w.kind}, depth ${w.depth}) at ${w.from.map(Math.round).join(' ')}`;
const fits = (x: number, z: number, more = 0.06) =>
	space.free(x, height(x, z), z, GIRTH + more, TALL);

/** The free place nearest to a wish, within some metres. */
function near([x, z]: Pt, most = 3): Pt | null {
	for (let r = 0; r <= most; r += 0.3)
		for (let k = 0; k < 16; k++) {
			const a = (k / 16) * Math.PI * 2;
			const p: Pt = [x + Math.cos(a) * r, z + Math.sin(a) * r];
			if (fits(...p)) return p;
		}
	return null;
}

/** Metres round both ends in which a way through a yard is looked for. */
const FAR = [26, 120] as const;

/** In from the outside, to the middle, once round it, and out again; a word where there is no way. */
function tour(w: WayIn, yard: Yard, round = true): Pt[] | string {
	const outside = near(placeIn(w, -1.4, 0), 0.8);
	const inside = near(placeIn(w, w.length + 1.2, 0), 0.8);
	const middle = near(yard.at);
	if (!outside || !inside || !middle) return 'no place to stand';
	// Round one corner is enough in most yards; in the largest the way goes far round.
	const over = (a: Pt, b: Pt, room?: number) => {
		const near = wayOver(fits, a, b, room);
		return near.length || room !== FAR[0] ? near : wayOver(fits, a, b, FAR[1]);
	};
	const through = over(outside, inside, 3);
	if (!through.length) return 'no way through';
	const [there, back] = [over(inside, middle, FAR[0]), over(middle, inside, FAR[0])];
	if (!there.length) return 'no way to the middle';
	const r = Math.min(Math.max(yard.room - 1.2, 0.6), 4);
	const about: Pt[] = [];
	for (let k = 0; round && k < 6; k++) {
		const a = (k / 6) * Math.PI * 2;
		const p = near([yard.at[0] + Math.cos(a) * r, yard.at[1] + Math.sin(a) * r], 1);
		if (p) about.push(...over(about.at(-1) ?? middle, p, 8));
	}
	const home = about.length ? over(about.at(-1)!, inside, FAR[0]) : back;
	return [...through, ...there, ...about, ...home, ...[...through].reverse()];
}

describe('the walker', () => {
	test(
		'comes into every yard, to its middle and out again',
		() => {
			const wrong: string[] = [];
			const wish = newWish();
			const dt = 1 / 12;
			for (const w of ways) {
				const yard = yards.get(w.yard)!;
				const line = tour(w, yard, false);
				if (typeof line === 'string') {
					wrong.push(`${name(w)}: ${line}`);
					continue;
				}
				const [x, z] = line[0]!;
				const who = standing(x, height(x, z), z, Math.atan2(w.dir[0], -w.dir[1]));
				const led = new Led(line);
				let [t, nearest] = [0, Infinity];
				for (; !led.there && t < line.length * 0.6 + 12; t += dt) {
					led.wish(who, dt, wish);
					walk(who, wish, dt, space);
					nearest = Math.min(nearest, Math.hypot(who.x - yard.at[0], who.z - yard.at[1]));
				}
				if (!led.there) wrong.push(`${name(w)}: stuck at ${who.x.toFixed(1)} ${who.z.toFixed(1)}`);
				else if (nearest > 3.5) wrong.push(`${name(w)}: never at its middle`);
			}
			expect(wrong).toEqual([]);
		},
		MINUTES
	);

	test(
		'goes in and round and out through 64 of all kinds, and the eye is never in a wall',
		() => {
			const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
			const town = { space, air, offers: [], yards: [] } as unknown as Town;
			// One in two is a second yard or a deeper one, and every kind and size has its turn.
			const drawn = [...ways].sort((a, b) => chance(a.id, 71) - chance(b.id, 71));
			const [first, deep] = [drawn.filter((w) => w.depth === 1), drawn.filter((w) => w.depth > 1)];
			const wrong: string[] = [];
			const seen = new Set<string>();
			// The draw may miss a rare kind, so two of each come on top.
			const kinds = [...new Set(ways.map((w) => w.kind))];
			const each = kinds.flatMap((kind) => drawn.filter((w) => w.kind === kind).slice(0, 2));
			for (const w of new Set([...first.slice(0, 40), ...deep.slice(0, 24), ...each])) {
				const line = tour(w, yards.get(w.yard)!);
				if (typeof line === 'string') {
					wrong.push(`${name(w)}: ${line}`);
					continue;
				}
				seen.add(w.kind);
				const [x, z] = line[0]!;
				const y = height(x, z);
				const go = new Trial(town, 0, { x, y, z, yaw: Math.atan2(w.dir[0], -w.dir[1]) }, 1 / 30);
				const led = new Led(line);
				const wish = newWish();
				const { m } = go.t;
				for (let t = 0; !led.there && t < line.length * 0.6 + 12; t += go.dt) {
					led.wish(m.walker, go.dt, wish);
					go.step({ ahead: wish.ahead, turn: wish.turn });
					const { cam } = m;
					if (walls.blocks(cam.x, cam.z, 0.12))
						wrong.push(
							`${name(w)}: the eye is in a wall at ${cam.x.toFixed(1)} ${cam.z.toFixed(1)}`
						);
					if (Math.abs(cam.y - height(cam.x, cam.z) - EYE) > 0.4)
						wrong.push(`${name(w)}: the eye leaves the floor`);
					if (wrong.length > 20) break;
				}
				if (!led.there)
					wrong.push(`${name(w)}: stuck at ${m.walker.x.toFixed(1)} ${m.walker.z.toFixed(1)}`);
				if (go.seen.jump > 0.06) wrong.push(`${name(w)}: the picture jumps by ${go.seen.jump}`);
			}
			expect(wrong).toEqual([]);
			expect(seen.size).toBe(5);
		},
		MINUTES
	);
});

test('the floor of a way is where the walker walks', () => {
	const off = ways.filter((w) =>
		[0.25, 0.5, 0.75].some((k) => {
			const [x, z] = placeIn(w, w.length * k, 0);
			return Math.abs(space.floor(x, height(x, z), z) - floorAt(w, w.length * k)) > 0.15;
		})
	);
	expect(off.map(name)).toEqual([]);
});

test('"take me to a back yard" leads before a gateway, looking in', () => {
	const from = fromStreet(list, height);
	expect(from.length).toBeGreaterThan(1000);
	const stand = (x: number, z: number, yaw: number) =>
		fits(x, z, 0) && !space.driven(x, z) ? { x, y: height(x, z), z, yaw } : null;
	for (const [x, z] of [
		[0, 40],
		[500, -300],
		[-1200, 900],
		[900, 1700]
	] as const) {
		const spot = beforeYard(from, { x, z }, stand)!;
		const far = Math.hypot(spot.x - x, spot.z - z);
		expect(far).toBeWithin(12, 400);
		const way = from.find(
			(w) =>
				onWay(w, spot.x, spot.z)[0] > -3.3 &&
				onWay(w, spot.x, spot.z)[0] < 0 &&
				Math.abs(onWay(w, spot.x, spot.z)[1]) < 0.1
		)!;
		const who = standing(spot.x, spot.y, spot.z, spot.yaw);
		const wish = { ...newWish(), ahead: 1 };
		for (let t = 0; t < way.length / 1.2 + 6; t += 1 / 30) walk(who, wish, 1 / 30, space);
		expect(onWay(way, who.x, who.z)[0]).toBeGreaterThan(way.length);
	}
});

let people: People;
let life: Life;
const laps: Ways = { at: [], loops: [] };
const at = { x: 0, y: 0, z: 0, heading: 0 };
const dry = { rain: 0, snowfall: 0 };
beforeAll(() => {
	const files = ['ground', 'buildings', 'props', 'streets'].map((n) => [n, asset(n)]);
	life = yardLife({ baked: Object.fromEntries(files) as Baked, height, walls }, laps);
	people = new People(inBlocks(life.people), laps, height);
}, 90_000);
const outAt = (hour: number, season = 'summer') => {
	const crowd = crowdAt({ hour, season, ...dry });
	return people.list.filter((p) => p.rank < crowd[SCENES.indexOf(p.place)]!);
};
/** The way a person belongs to; whoever stands on a balcony belongs to none. */
const wayOf = ({ seed }: Person) =>
	seed < 70e6 ? Math.floor((seed - 60e6) / 8) : Math.floor((seed - 70e6) / 64);

describe('whoever lives in the yards', () => {
	test('is there in the afternoon, a few in each yard, and nobody at three at night', () => {
		expect(outAt(17.5).length).toBeGreaterThan(400);
		expect(outAt(3)).toEqual([]);
		const by = new Map<number, number>();
		for (const p of outAt(17.5)) if (p.seed < 90e6) by.set(wayOf(p), (by.get(wayOf(p)) ?? 0) + 1);
		const many = [...by.values()];
		expect(Math.max(...many)).toBeLessThanOrEqual(7);
		expect(many.filter((n) => n <= 5).length).toBeGreaterThan(many.length * 0.95);
	});

	test('children play in the afternoon and craftsmen work by day', () => {
		const of = (place: string, hour: number) => outAt(hour).filter((p) => p.place === place).length;
		expect(of('play', 16.5)).toBeGreaterThan(40);
		expect(of('play', 9) + of('play', 21)).toBe(0);
		expect(of('work', 11)).toBeGreaterThan(20);
		expect(of('work', 20)).toBe(0);
	});

	test('goes round trees, sheds and walls, and is in a wall only behind the own back door', () => {
		const doors = new Map(life.doors.map((d) => [d.way.id, d]));
		const wrong: string[] = [];
		people.list.forEach((p, i) => {
			for (let time = 0; time < (p.loop ? 340 : 1); time += 1.7) {
				people.whereIs(i, time, at);
				if (p.seed >= 90e6 || !walls.blocks(at.x, at.z, 0.15)) continue;
				const d = doors.get(wayOf(p))!;
				const off = Math.hypot(at.x - d.at[0], at.z - d.at[1]);
				if (off > BEHIND + 0.45) wrong.push(`${p.seed} at ${at.x.toFixed(1)} ${at.z.toFixed(1)}`);
			}
		});
		expect(wrong).toEqual([]);
	});

	test('walks out through the gateways to the street and home again', () => {
		let through = 0;
		people.list.forEach((p, i) => {
			if (!p.loop || p.place !== 'yard' || p.seed % 8) return;
			const way = ways[wayOf(p)]!;
			const lasts = (p.loop.count * p.loop.step) / p.loop.pace;
			const places = Array.from({ length: Math.ceil(lasts) }, (_, k) => {
				people.whereIs(i, k, at);
				return onWay(way, at.x, at.z)[0];
			});
			if (Math.min(...places) < 0 && Math.max(...places) > way.length) through++;
		});
		expect(through).toBe(life.doors.length);
	});
});

/** The first of the samples at the end of a lap that all lie in one place. */
const homeOf = ({ start, count, step }: Loop) => {
	let i = count - 1;
	const x = (k: number) => laps.at[(start + k) * 4]!;
	while (i > 0 && x(i - 1) === x(count - 1)) i--;
	return i * step;
};
test('presses the light on the stairs, which burns for three minutes', () => {
	life.doors.forEach((d, n) => {
		const i = people.list.findIndex((p) => p.seed === 60e6 + d.way.id * 8);
		const who = people.list[i]!;
		const lap = { loop: who.loop!, home: homeOf(who.loop!) };
		const { every, at: home } = homeEvery(lap, who);
		const later = 86_400 + n;
		const second = later + ((((home - later) % every) + every) % every);
		people.whereIs(i, second + 0.6, at);
		expect(Math.hypot(at.x - d.at[0], at.z - d.at[1])).toBeLessThan(BEHIND + 0.3);
		expect(burnsAt(lap, who, second - 1.5)).toBe(false);
		expect(burnsAt(lap, who, second + 1.5)).toBe(true);
		expect(burnsAt(lap, who, second + BURNS - 1.5)).toBe(true);
		expect(burnsAt(lap, who, second + BURNS + 1.5)).toBe(every < BURNS);
	});
});
