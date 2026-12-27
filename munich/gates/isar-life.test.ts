// Life in the water of the southern Isar. Mallards: on calm water or on the gravel, never in the
// air or on somebody's blanket. People: nobody stands deep in the river or drifts in it in April.
import { beforeAll, expect, test } from 'bun:test';
import { onCourse, placeAt } from '../engine/isar/course';
import { duck } from '../engine/isar/ducks/form';
import { type Duck, ducksOf, swimAt } from '../engine/isar/ducks/plan';
import { Floor } from '../engine/isar/floor';
import { guests } from '../engine/isar/folk/cast';
import { drifters, drifts } from '../engine/isar/folk/drift';
import { roundsOf } from '../engine/isar/folk/rounds';
import { footAt, LAWNS, southGreen } from '../engine/isar/green';
import { southGround } from '../engine/isar/lawn/open';
import { type Camp, campsOf, type Site, thingsOn } from '../engine/isar/lawn/plan';
import { tracksOf } from '../engine/isar/lawn/tracks';
import { floodWall } from '../engine/isar/lawn/wall';
import { shoreNow } from '../engine/isar/shore';
import { solid } from '../engine/isar/solid';
import { fullness, type Sky } from '../engine/isar/things/air';
import { besidePaths, trunksOf } from '../engine/isar/trunks';
import { Near, waysOf } from '../engine/isar/ways';
import { nothing } from '../engine/meadow/contract';
import { wideGreen } from '../engine/meadow/wide';
import { lay } from '../engine/riverside/decks';
import { Sheet } from '../engine/water/sheet';
import { asset, ground } from './read';

let site: Site;
let camps: Camp[];
let ducks: Duck[];
beforeAll(() => {
	const height = ground();
	const water = asset<ConstructorParameters<typeof Sheet>[0]>('water');
	new Sheet(water.meta, water.arrays, height);
	const { sheet, rims } = shoreNow()!;
	const [land, streets, props] = [southGround(asset('ground')), asset('streets'), asset('props')];
	const floor = new Floor(land.arrays, height);
	floor.sheet = sheet;
	const ways = waysOf(streets);
	const trunk = trunksOf(besidePaths(props.arrays, streets));
	site = { floor, rims, near: new Near(ways), ways, trunk };
	camps = campsOf(site);
	ducks = ducksOf(site, camps);
}, 60_000);

test('swim where the water carries them, all the time, and rest on dry gravel', () => {
	expect(ducks.filter((d) => d.swims).length).toBeGreaterThan(50);
	expect(ducks.filter((d) => !d.swims).length).toBeGreaterThan(15);
	for (const d of ducks)
		for (const time of d.swims ? [0, 7.3, 31, 88, 1234.5] : [0]) {
			const { x, y, z } = swimAt(d, time);
			const dry = site.floor.dry(x, z);
			expect(dry).not.toBeNull();
			if (d.swims) {
				expect(dry!).toBeLessThan(-0.12);
				expect(Math.abs(y - site.floor.sheet!.here.level)).toBeLessThan(0.05);
			} else expect(Math.abs(y - site.floor.at(x, z))).toBeLessThan(0.08);
			for (const c of camps) expect(Math.hypot(c.x - x, c.z - z)).toBeGreaterThan(2);
		}
});

test('are never one inside the other, and swim forwards without a jump', () => {
	for (const time of [0, 13, 57.7])
		for (const [i, a] of ducks.entries())
			for (const b of ducks.slice(i + 1, i + 8)) {
				const [p, q] = [{ ...swimAt(a, time) }, swimAt(b, time)];
				expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.3);
			}
	for (const d of ducks.filter((one) => one.swims).slice(0, 30)) {
		const [a, b] = [{ ...swimAt(d, 20) }, swimAt(d, 20.1)];
		const [dx, dz] = [b.x - a.x, b.z - a.z];
		expect(Math.hypot(dx, dz)).toBeLessThan(0.06);
		expect(dx * Math.sin(b.turn) + dz * Math.cos(b.turn)).toBeGreaterThan(0);
	}
});

test('nobody lays a blanket on a trodden way, a stone step or beside a tub', () => {
	const fixed = thingsOn(site, []);
	const ways = tracksOf(site).flatMap(({ line }) => line);
	const near = (x: number, z: number, all: readonly (readonly [number, number])[]) =>
		Math.min(...all.map(([a, b]) => Math.hypot(a - x, b - z)));
	const spots = (kinds: readonly string[]) =>
		fixed.filter((t) => kinds.includes(t.kind)).map((t) => [t.x, t.z] as const);
	const [tubs, rest] = [spots(['tub', 'kiosk']), spots(['bench', 'bin', 'block', 'sign'])];
	for (const { x, z } of camps) {
		expect(near(x, z, ways)).toBeGreaterThan(1.4);
		expect(near(x, z, tubs)).toBeGreaterThan(4);
		expect(near(x, z, rest)).toBeGreaterThan(1.9);
	}
	expect(camps.length).toBeGreaterThan(450);
});

test('nobody sits where a bridge comes down to the bank and their head would be on the road', () => {
	const height = ground();
	const decks = lay(height);
	const through = camps.filter(({ x, z }) =>
		[-1.8, 0, 1.8].some((a) =>
			[-1.8, 0, 1.8].some((b) => {
				const deck = decks.find((d) => d.covers(x + a, z + b));
				return deck && deck.at(x + a, z + b) - site.floor.at(x + a, z + b) < 3;
			})
		)
	);
	expect(through.map(({ x, z }) => [Math.round(x), Math.round(z)])).toEqual([]);
});

test('one walks round the flood wall, a bench and the kiosk, and every path stays open', () => {
	const things = [...thingsOn(site, camps)];
	things.push(...floodWall(site, things));
	const { free } = solid(things);
	let some = 0;
	for (const { kind, x, y, z } of things) {
		if (!['wall', 'kiosk', 'bench', 'tub'].includes(kind)) continue;
		some++;
		expect(free(x, y, z)).toBe(false);
		expect(free(x, y + 3.2, z)).toBeNull();
	}
	expect(some).toBeGreaterThan(300);
	for (const { line } of site.ways)
		for (const [x, z] of line) expect(free(x, site.floor.at(x, z), z)).toBeNull();
});

test('people walk, run and ride on both banks, all the way along', () => {
	const { at, loops } = roundsOf(site, site.floor.at.bind(site.floor));
	const there = { right: new Set<number>(), left: new Set<number>() };
	for (const { start, count } of loops)
		for (let i = start; i < start + count; i += 5) {
			const c = onCourse(at[i * 4]!, at[i * 4 + 2]!);
			if (c) there[c[1] > 0 ? 'right' : 'left'].add(Math.floor(c[0] / 100));
		}
	const all = Array.from({ length: 19 }, (_, i) => i);
	expect(all.filter((i) => !there.right.has(i))).toEqual([]);
	// From the railway to the first lawn the left bank is a street: there the city's own people walk.
	expect(all.filter((i) => (i < 1 || i > 4) && !there.left.has(i))).toEqual([]);
});

test('people stand deep in the river and drift down it in summer only', () => {
	const lanes = drifts(site);
	const wet = [
		...guests(site, camps, []).filter(({ person: p }) => {
			return p.doing === 'stand' && (site.floor.dry(p.x, p.z) ?? 1) < -0.08;
		}),
		...drifters(lanes.loops)
	];
	const most = (season: string) => {
		const air = { season, rain: 0, snowfall: 0, snow: 0, cover: 0, wet: 0 };
		return Math.max(...[13, 15, 17, 19].map((hour) => fullness({ ...air, hour } as Sky)));
	};
	const there = (season: string) => wet.filter((g) => g.person.rank < most(season)).length;
	expect(there('summer')).toBeGreaterThan(60);
	for (const season of ['spring', 'autumn', 'winter']) expect(there(season)).toBe(0);
});

test('are as big as a mallard and cost little', () => {
	for (const drake of [true, false]) {
		const shape = duck(drake);
		const g = shape.geometry();
		g.computeBoundingBox();
		const { min, max } = g.boundingBox!;
		expect(max.z - min.z).toBeGreaterThan(0.44);
		expect(max.z - min.z).toBeLessThan(0.62);
		expect(max.y).toBeLessThan(0.32);
		expect(min.y).toBeLessThan(0);
		expect(shape.triangles).toBeLessThan(700);
	}
});

test('no lawn grows on the gravel the river covers every spring', () => {
	const green = southGreen(wideGreen(asset('ground').arrays, []), asset('streets'));
	const out = nothing();
	const wrong: string[] = [];
	for (let s = 0; s < LAWNS; s += 5)
		for (let up = -16; up < -2; up += 1) {
			const [x, z] = placeAt(s, footAt(s, 'right') + up);
			const dry = site.floor.dry(x, z);
			if (dry !== null && dry < 0.7 && green(x, z, out).edge > 0) wrong.push(`${s} ${up}`);
		}
	expect(wrong).toEqual([]);
});
