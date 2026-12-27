// What a yard sounds like, who sits at its tables, and that nothing stands in anybody's way there.
import { beforeAll, describe, expect, test } from 'bun:test';
import type { Pt } from '../city/geo';
import type { HeightAt } from '../city/height';
import { type Outline, Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { openPassages } from '../engine/landmarks/passages';
import { GIRTH } from '../engine/move/walk';
import type { Baked } from '../engine/parts';
import { inBlocks, People } from '../engine/people/table';
import type { Here } from '../engine/sound/asks/ask';
import { Place } from '../engine/sound/place';
import type { Source } from '../engine/sound/sources';
import { DAY, sunAt } from '../engine/sun';
import { makerOf } from '../engine/yards/court';
import type { Court } from '../engine/yards/court/court';
import { isOpen } from '../engine/yards/court/region';
import { within } from '../engine/yards/court/site';
import { type Life, yardLife } from '../engine/yards/life';
import { backDoorAt, within as inYard } from '../engine/yards/life/doors';
import { AWAY, Guests, guests, seated, tellSeats } from '../engine/yards/life/guests';
import { wayOver } from '../engine/yards/life/route';
import { yardSounds } from '../engine/yards/life/sound';
import { placeIn, waysIn } from '../engine/yards/plan';
import { asset, ground, outlines } from './read';

const MINUTES = 240_000;
const height: HeightAt = ground();
const names = ['ground', 'buildings', 'props', 'streets'].map((n) => [n, asset(n)]);
const baked = Object.fromEntries(names) as Baked;
let list: Outline[];
let walls: Walls;
let life: Life;
let people: People;
let courts: Court[];
let maker: ReturnType<typeof makerOf>;
beforeAll(() => {
	list = outlines().list;
	openPassages(list);
	walls = new Walls(list);
	const ways = { at: [], loops: [] };
	life = yardLife({ baked, height, walls }, ways);
	people = new People(inBlocks([...life.people, ...guests()]), ways, height);
	maker = makerOf(baked, height);
	const near = life.doors.filter((d) => Math.hypot(...d.yard.at) < 760).slice(0, 40);
	courts = near.map((d) => maker.make(d.yard));
}, MINUTES);

type Season = Parameters<typeof airFor>[0];
const hereAt = ([x, z]: readonly [number, number], season: Season, hour: number): Here => {
	const air = airFor(season, 'clear', hour, sunAt(DAY[season], hour));
	const spot = { x, z, above: 1.7, y: height(x, z) + 1.7, time: 5, below: false, inside: false };
	return { ...spot, air, shows: () => true };
};

describe('behind the gateway', () => {
	const heard = (season: Season, hour: number) => {
		const ask = yardSounds(life.doors);
		return life.doors.flatMap((d) => {
			const said: Source[] = [];
			ask(hereAt(d.yard.at, season, hour), (s) => said.push({ ...s }));
			return said;
		});
	};
	const many = (sources: readonly Source[], kind: Source['kind']) =>
		new Set(sources.filter((s) => s.kind === kind && (s.louder ?? 0) > -12).map((s) => s.id)).size;

	test('dishes sound at supper, a radio by day, the blackbird at dusk in June', () => {
		const [supper, noon, night] = [heard('summer', 19.5), heard('summer', 11), heard('summer', 2)];
		expect(many(supper, 'table')).toBeGreaterThan(60);
		expect(many(noon, 'table')).toBeLessThan(many(supper, 'table') / 4);
		expect(many(noon, 'murmur')).toBeGreaterThan(20);
		expect(many(supper, 'murmur')).toBe(0);
		expect(many(supper, 'blackbird')).toBeGreaterThan(40);
		expect(night).toEqual([]);
		expect(many(heard('winter', 19.5), 'blackbird')).toBe(0);
	});

	test('most yards answer as yards, and their houses hide the street', () => {
		const place = new Place(walls, height);
		let [answers, quiet] = [0, 0];
		for (const { yard, way } of life.doors) {
			const [x, z] = yard.at;
			if (place.room(x, z, 1.7) === 'yard') answers++;
			const [sx, sz] = placeIn(way, -7, 0);
			const ear = { x, y: height(x, z) + 1.7, z };
			if (place.between(ear, sx, height(sx, sz) + 0.6, sz) > 0.6) quiet++;
		}
		expect(answers / life.doors.length).toBeGreaterThan(0.6);
		expect(quiet / life.doors.length).toBeGreaterThan(0.75);
	});
});

describe('in a furnished yard', () => {
	test('nothing stands in the way of whoever lives there', () => {
		const at = { x: 0, y: 0, z: 0, heading: 0 };
		let [all, hits] = [0, 0];
		const by = new Map(courts.map((c) => [c.region.yard.id, c]));
		const yardOf = new Map(life.doors.map((d) => [d.way.id, by.get(d.yard.id)]));
		people.list.forEach((p, i) => {
			if (p.seed >= 80e6) return;
			const way = p.seed < 70e6 ? (p.seed - 60e6) / 8 : (p.seed - 70e6) / 64;
			const court = yardOf.get(Math.floor(way));
			if (!court) return;
			for (let time = 0; time < (p.loop ? 300 : 1); time += 1.5) {
				people.whereIs(i, time, at);
				const { x, z } = at;
				all++;
				if (court.rects.some((r) => r.tall > 0.35 && r.tall < 9 && within(r, x, z, 0.05))) hits++;
			}
		});
		expect(all).toBeGreaterThan(5000);
		expect(hits / all).toBeLessThan(0.002);
	});

	test('the back door is drawn where whoever lives there walks through', () => {
		const near = new Map(courts.map((c) => [c.region.yard.id, c.region]));
		const own = life.doors.filter((d) => near.has(d.yard.id));
		const drawn = own.filter(({ yard, at }) =>
			near.get(yard.id)!.walls.some(({ h, f, s, t, from, open }) => {
				const u = backDoorAt(h, f, s, from, open);
				if (u === null) return false;
				const [x, z] = [s.ax + t[0] * (u - from), s.az + t[1] * (u - from)];
				return Math.hypot(x - at[0], z - at[1]) < 0.05;
			})
		);
		expect(drawn.length / own.length).toBeGreaterThan(0.95);
	});

	test('guests sit on chairs, each on another one, and look at their table', () => {
		const seats = courts.flatMap((c) => c.seats);
		expect(seats.length).toBeGreaterThan(100);
		const scene = {};
		const joined = new Guests(people, scene);
		tellSeats(scene, seats);
		joined.update();
		const at = { x: 0, y: 0, z: 0, heading: 0 };
		const sit = people.list.flatMap((p, i) => {
			if (p.seed < 80e6 || p.seed >= 90e6) return [];
			people.whereIs(i, 7, at);
			return at.x === AWAY ? [] : [{ ...at, rank: people.rank(i) }];
		});
		expect(sit.length).toBe(seated(seats).length);
		expect(new Set(sit.map((s) => `${s.x},${s.z}`)).size).toBe(sit.length);
		const tables = courts.flatMap((c) => c.rects);
		for (const { x, z, heading } of sit) {
			const far = (r: { x: number; z: number }) => Math.hypot(r.x - x, r.z - z);
			const near = tables.reduce((a, b) => (far(b) < far(a) ? b : a));
			const [dx, dz] = [(near.x - x) / far(near), (near.z - z) / far(near)];
			expect(dx * Math.sin(heading) - dz * Math.cos(heading)).toBeGreaterThan(0.8);
		}
	});
});

describe('past everything that stands there', () => {
	test(
		'whoever walks still gets from the gateway to the middle',
		() => {
			const yards = new Map(maker.yards.map((y) => [y.id, y]));
			const shut: number[] = [];
			for (const way of waysIn(baked.buildings.arrays, height)) {
				if (way.id % 16) continue;
				const { region, rects } = maker.make(yards.get(way.yard)!);
				const free = (x: number, z: number) =>
					isOpen(region, x, z) && !rects.some((r) => r.tall > 0.3 && within(r, x, z, GIRTH));
				// The middle, or the free place nearest to it: a table may stand there.
				const [x, z] = region.yard.at;
				const near = Array.from({ length: 441 }, (_, k): Pt => {
					return [x + ((k % 21) - 10) / 2, z + (Math.floor(k / 21) - 10) / 2];
				})
					.filter((p) => free(...p))
					.sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
				if (!near[0] || !wayOver(free, inYard(way), near[0], 60)) shut.push(way.id);
			}
			expect(shut).toEqual([]);
		},
		MINUTES
	);

	test('a cat sits on a shed here and there', () => {
		const cats = life.things.filter((t) => t.kind === 'cat');
		expect(cats.length).toBeGreaterThan(10);
		for (const c of cats) expect(c.y).toBeGreaterThan(0.8);
	});
});
