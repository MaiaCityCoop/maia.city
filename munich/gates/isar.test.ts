// The walk along the Isar south of the Ludwigsbrücke: gravel that reaches the water and wades into
// it, a deep gap in every row of boulders, steps that lead a swimmer out, nothing in the air, in
// the ground, on a path or under water, people clad for the day, and a price a phone can pay.
import { beforeAll, describe, expect, test } from 'bun:test';
import { Group, type InstancedMesh, PerspectiveCamera } from 'three';
import type { HeightAt } from '../city/height';
import type { Arrays } from '../city/pack';
import { away, southWalk } from '../engine/isar';
import { LONG, onCourse, placeAt } from '../engine/isar/course';
import { Floor } from '../engine/isar/floor';
import { type Guest, guests, LAWN } from '../engine/isar/folk/cast';
import { drifters, drifts } from '../engine/isar/folk/drift';
import { roundsOf } from '../engine/isar/folk/rounds';
import { footAt, LAWNS, southGreen } from '../engine/isar/green';
import { lowest, MOVE, OWN } from '../engine/isar/folk/poses';
import { southGround } from '../engine/isar/lawn/open';
import { type Camp, campsOf, type Site, STAIRS, stairs, thingsOn } from '../engine/isar/lawn/plan';
import { rails } from '../engine/isar/lawn/rails';
import { tracksOf } from '../engine/isar/lawn/tracks';
import { sowing } from '../engine/isar/lawn/wood';
import { shapeOf, skinsOf } from '../engine/isar/ribbon';
import { shoreNow } from '../engine/isar/shore';
import { BARS, CHANNEL, LEFT, RIGHT, rowAt, SILLS, scrubAt } from '../engine/isar/shore/plan';
import { rimAt } from '../engine/isar/shore/rims';
import { fullness, KINDS, type Thing, Things } from '../engine/isar/things';
import { floodWall } from '../engine/isar/lawn/wall';
import { besidePaths, trunksOf } from '../engine/isar/trunks';
import { Near, ours, waysOf } from '../engine/isar/ways';
import { bare, type GreenAt, nothing, REACH } from '../engine/meadow/contract';
import type { Frame } from '../engine/part';
import type { Baked, Kit } from '../engine/parts';
import { lookOf } from '../engine/people/wardrobe';
import { bridged, onDeck } from '../engine/riverside/decks';
import { Sheet } from '../engine/water/sheet';
import { asset, ground } from './read';

let site: Site;
let height: HeightAt;
let list: Thing[];
let camps: Camp[];
let people: Guest[];
let baked: Baked;

beforeAll(() => {
	height = ground();
	const water = asset<ConstructorParameters<typeof Sheet>[0]>('water');
	new Sheet(water.meta, water.arrays, height);
	const { sheet, rims } = shoreNow()!;
	const [land, streets, props] = ['ground', 'streets', 'props'].map((name) => asset(name));
	baked = { ground: southGround(land!), streets, props } as unknown as Baked;
	const floor = new Floor(baked.ground.arrays, height);
	floor.sheet = sheet;
	const ways = waysOf(baked.streets);
	const trunk = trunksOf(besidePaths(baked.props.arrays, baked.streets));
	site = { floor, rims, near: new Near(ways), ways, trunk };
	camps = campsOf(site);
	list = [...thingsOn(site, camps), ...rails(site)];
	const over = bridged(height);
	const at = (x: number, z: number) => (onDeck(x, z) ? over(x, z) : floor.at(x, z));
	people = guests(site, camps, roundsOf(site, at).loops);
}, 120_000);

const sky = (more: object) => ({
	...{ season: 'summer', hour: 18.5, rain: 0, snowfall: 0, snow: 0, cover: 0.1, wet: 0 },
	...more
});

test('no tree, lamp or bin of the map stands in a path', () => {
	const inWay = (at: Int32Array) => {
		let n = 0;
		for (let i = 0; i < at.length; i += 3) {
			const [x, z] = [at[i + 1]! / 100, at[i + 2]! / 100];
			const c = z > 644 && x < 900 ? onCourse(x, z) : null;
			if (c && ours(...c) && site.near.off(x, z) < 0.3) n++;
		}
		return n;
	};
	const { props, streets } = baked;
	expect(inWay(props.arrays.at as Int32Array)).toBeGreaterThan(10);
	const moved = besidePaths(props.arrays, streets);
	expect(inWay(moved.at as Int32Array)).toBe(0);
	// A few trees of our own come after the map's, and still every tree has its size.
	const own = (moved.at!.length - props.arrays.at!.length) / 3;
	expect(own).toBeGreaterThan(10);
	expect(moved.trees!.length - props.arrays.trees!.length).toBe(own * 3);
	// Trees are planted at the city's height; where the gravel lies lower they would hang in the air.
	const hangs: string[] = [];
	for (let i = 0; i < moved.trees!.length; i += 3) {
		const [x, z] = [moved.at![i + 1]! / 100, moved.at![i + 2]! / 100];
		const c = z > 644 && z < 2290 && x < 900 ? onCourse(x, z) : null;
		if (c && ours(...c) && height(x, z) - site.floor.at(x, z) > 0.5) hangs.push(`${x}, ${z}`);
	}
	expect(hangs).toEqual([]);
});

test('the grass is high at the foot of the bank and thin where people lie', () => {
	for (let s = 40; s < LAWNS; s += 20)
		for (const side of ['right', 'left'] as const)
			expect(Math.abs(footAt(s, side) - rimAt(site.rims[side], s))).toBeLessThan(1);
	const plain: GreenAt = (_x, _z, out) => Object.assign(bare(out), { edge: REACH, meadow: 1 });
	const green = southGreen(plain, baked.streets);
	const [here, twice] = [nothing(), nothing()];
	let [high, thin, all] = [0, 0, 0];
	for (let s = 60; s < 1840; s += 7)
		for (let up = 0; up < 50; up += 3.1) {
			const [x, z] = placeAt(s, footAt(s, 'right') + up);
			green(x, z, here);
			expect(green(x, z, twice)).toEqual(here);
			expect(here.meadow + here.flowers + here.bank).toBeLessThan(1.001);
			all++;
			if (here.bank > 0.4) high++;
			if (here.wear > 0.25) thin++;
		}
	expect(high / all).toBeGreaterThan(0.04);
	expect(high / all).toBeLessThan(0.25);
	expect(thin / all).toBeGreaterThan(0.03);
	expect(thin / all).toBeLessThan(0.3);
	expect(green(0, 0, here).meadow).toBe(1);
});

describe('the river between its banks', () => {
	test('is walked for the whole two kilometres', () => {
		expect(LONG).toBeGreaterThan(1900);
		expect(away(...placeAt(0, 0))).toBeLessThan(30);
		expect(placeAt(LONG, 0)[1]).toBeLessThan(1000);
		expect(placeAt(0, 0)[1]).toBeGreaterThan(2250);
	});

	test('gravel runs into the water without a step, down to where one swims', () => {
		let deep = 0;
		let all = 0;
		for (let s = 40; s < 1860; s += 20) {
			if (rowAt(RIGHT, s) < 6 || SILLS.some((sill) => Math.abs(sill.s - s) < 16)) continue;
			const rim = rimAt(site.rims.right, s);
			let last = Number.NaN;
			let least = 0;
			for (let v = rim - 1; v > -8; v -= 0.5) {
				const [x, z] = placeAt(s, v);
				const dry = site.floor.dry(x, z);
				if (dry === null) continue;
				// Over the gravel the grown bank is as steep as the lawn it comes from.
				if (Math.max(last, dry) < 0.7) expect(Math.abs(dry - last)).toBeLessThan(0.5);
				last = dry;
				least = Math.min(least, dry);
			}
			all++;
			if (least < -1.3) deep++;
		}
		expect(all).toBeGreaterThan(50);
		expect(deep / all).toBeGreaterThan(0.9);
	});

	test('one can swim the whole way down between the gravel, without touching ground', () => {
		let last = rowAt(CHANNEL, 60);
		for (let s = 60; s < 1900; s += 4) {
			let best = 0;
			let here = last;
			for (let v = last - 6; v <= last + 6; v += 0.5) {
				const dry = site.floor.dry(...placeAt(s, v)) ?? 9;
				if (dry < best) [best, here] = [dry, v];
			}
			expect(best).toBeLessThan(-1.05);
			last = here;
		}
	});

	test('every row of boulders lets a swimmer pass and stands out of the water beside the gap', () => {
		for (const { s, gap } of SILLS) {
			let [open, dry] = [0, 0];
			for (let k = -6; k <= 6; k += 0.5) {
				let least = 0;
				for (let v = gap - 2.2; v <= gap + 2.2; v += 0.4)
					least += Math.min(site.floor.dry(...placeAt(s + k, v)) ?? 9, 0) / 12;
				open = k === -6 ? least : Math.max(open, least);
				for (let v = gap + 8; v < gap + 22; v += 0.5)
					if ((site.floor.dry(...placeAt(s + k, v)) ?? -9) > 0.02) dry++;
			}
			expect(open).toBeLessThan(-1.1);
			expect(dry).toBeGreaterThan(5);
		}
	});
});

describe('who and what is in the river', () => {
	test('who drifts down the river has water under them all the way, and nobody does in winter', () => {
		const lanes = drifts(site);
		const { sheet } = site.floor;
		for (const { start, count } of lanes.loops)
			for (let i = start; i < start + count; i++) {
				const [x, y, z] = [0, 1, 2].map((k) => lanes.at[i * 4 + k]!) as [number, number, number];
				expect(site.floor.dry(x, z)!).toBeLessThan(-0.75);
				const under = sheet!.here.level - y;
				if (i < start + count - 2) expect(Math.abs(under - 0.3)).toBeLessThan(0.15);
			}
		const all = drifters(lanes.loops);
		expect(all.length).toBeGreaterThan(40);
		expect(
			all.every(({ person }) => person.rank > fullness(sky({ season: 'winter' }) as never))
		).toBe(true);
	});

	test('islands of gravel stand a hand to a metre over the water', () => {
		for (const { s, v } of BARS) {
			const dry = site.floor.dry(...placeAt(s, v))!;
			expect(dry).toBeGreaterThan(0.3);
			expect(dry).toBeLessThan(1.2);
		}
	});

	test('steps lead from the left path down to the water or its gravel', () => {
		const blocks = stairs(site);
		for (const s of STAIRS) {
			const own = blocks.filter((b) => Math.abs((onCourse(b.x, b.z)?.[0] ?? -99) - s) < 3);
			const tops = own.map((b) => b.y).sort((a, b) => a - b);
			expect(own.length).toBeGreaterThan(8);
			for (let i = 1; i < tops.length; i++) expect(tops[i]! - tops[i - 1]!).toBeLessThan(0.21);
			const lowest_ = own.reduce((a, b) => (a.y < b.y ? a : b));
			expect(site.floor.dry(lowest_.x, lowest_.z)!).toBeLessThan(0.75);
		}
		expect(rowAt(LEFT, 300)).toBeGreaterThan(3);
	});
});

describe('what stands and lies there', () => {
	test('is on the ground, and on ground for it', () => {
		const wrong: string[] = [];
		for (const { kind, x, y, z, brought } of list) {
			const over = y - site.floor.at(x, z);
			const where = `${kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`;
			// These two have a foot of stone that goes on into the ground.
			const block = kind === 'block' || kind === 'kiosk';
			if (over < (block ? 0 : -0.02) || over > (block ? 0.75 : 0.1))
				wrong.push(`${where}: ${over}`);
			const dry = site.floor.dry(x, z);
			if (!block && dry !== null && dry < 0.2) wrong.push(`${where} is wet`);
			const under = site.floor.kind(x, z);
			if (dry === null && (under === 'road' || under === 'cycle'))
				wrong.push(`${where} on ${under}`);
			if (!block && site.near.off(x, z) < 0.25) wrong.push(`${where} on a path`);
			if (brought !== undefined && !(brought > 0 && brought < 1))
				wrong.push(`${where} never comes`);
		}
		expect(wrong.slice(0, 8)).toEqual([]);
	});

	test('is there for the whole way: a bench within 260 metres of any place on the right bank', () => {
		const at = list.filter((t) => t.kind === 'bench').map((t) => onCourse(t.x, t.z)!);
		for (let s = 100; s < 1850; s += 50)
			expect(Math.min(...at.filter((c) => c[1] > 0).map((c) => Math.abs(c[0] - s)))).toBeLessThan(
				260
			);
		expect(at.length).toBeGreaterThan(30);
	});

	test('fills on a summer evening and is gone in rain, snow and winter', () => {
		expect(fullness(sky({}) as never)).toBeGreaterThan(0.85);
		expect(fullness(sky({ rain: 0.6 }) as never)).toBe(0);
		expect(fullness(sky({ season: 'winter' }) as never)).toBeLessThan(0.04);
		expect(camps.filter((c) => c.rank < 0.9).length).toBeGreaterThan(250);
	});
});

test('the low flood wall runs behind the left lawns, open where paths come through', () => {
	const wall = floodWall(site, list);
	const far = (s: number) => Math.min(...wall.map(({ x, z }) => Math.abs(onCourse(x, z)![0] - s)));
	for (let s = 680; s < 1720; s += 20) if (s < 860 || s > 990) expect(far(s)).toBeLessThan(20);
	for (const { x, z, turn, y, wide } of wall) {
		const along = (m: number) => [x + Math.cos(turn!) * m, z - Math.sin(turn!) * m] as const;
		for (const m of [-1.2 * wide!, 0, 1.2 * wide!]) {
			expect(site.near.off(...along(m))).toBeGreaterThan(0.4);
			expect(y - site.floor.at(...along(m))).toBeLessThan(0.4);
			expect(site.floor.river(...along(m))).toBe(false);
		}
		for (const o of list) {
			const [dx, dz] = [o.x - x, o.z - z];
			if (Math.abs(dx * Math.cos(turn!) - dz * Math.sin(turn!)) > 1.4) continue;
			expect(Math.abs(dx * Math.sin(turn!) + dz * Math.cos(turn!))).toBeGreaterThan(0.6);
		}
	}
});

test('nothing stands or lies in a trunk', () => {
	const hits = list.filter(({ kind, x, z }) => site.trunk(x, z) < (kind === 'bench' ? 1 : 0.3));
	expect(hits.map(({ kind, x, z }) => `${kind} ${x.toFixed(0)}, ${z.toFixed(0)}`)).toEqual([]);
});

describe('the people', () => {
	test('lie and sit on the ground, not in it', () => {
		for (const pose of Object.values(OWN))
			for (const phase of [0, 0.2, 0.45, 0.7, 0.9]) {
				const { high } = lowest(pose(phase));
				expect(high).toBeGreaterThan(-0.03);
				expect(high).toBeLessThan(0.05);
			}
	});

	test('stay on dry ground, and those who wade have their feet on the bed', () => {
		let wading = 0;
		for (const { person } of people) {
			if (person.loop) continue;
			const dry = site.floor.dry(person.x, person.z);
			if (person.doing === 'stand' || person.kind === 'dog') {
				expect(dry ?? 0).toBeGreaterThan(-0.62);
				if ((dry ?? 1) < 0) wading++;
			} else expect(dry ?? 1).toBeGreaterThan(0.1);
		}
		expect(wading).toBeGreaterThan(60);
	});

	test('are clad: swimwear in summer only, for grown people, and never less than that', () => {
		for (const { person, wears } of people) {
			if (person.kind === 'dog') continue;
			for (const season of ['summer', 'winter'] as const) {
				const look = lookOf(person, season);
				wears?.(look, season);
				expect(look.pieces.length).toBeGreaterThan(3);
				// Only bathers go with bare feet.
				const swims = look.colours[4] === look.colours[0];
				if (!swims) continue;
				expect(season).toBe('summer');
				expect(person.kind).toBe('adult');
				expect(look.pieces).toContain('shorts');
				expect(look.colours[3]).not.toBe(look.colours[0]);
			}
		}
	});

	test('come with the sun, and one who runs comes in any weather', () => {
		const lawn = people.filter((g) => g.person.place === LAWN).length;
		const goes = people.filter((g) => g.person.loop);
		expect(lawn).toBeGreaterThan(700);
		expect(goes.length).toBeGreaterThan(200);
		const always = goes.filter((g) => g.person.rank < 0.01).length;
		expect(always).toBeGreaterThan(0);
		expect(always).toBeLessThan(8);
		expect(new Set(Object.values(MOVE)).size).toBe(5);
		expect(goes.filter((g) => g.rides).length).toBeGreaterThan(20);
	});
});

describe('what it costs', () => {
	const frame = (x: number, z: number, y: number): Frame => {
		const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 5000);
		camera.position.set(x, y, z);
		return { dt: 0, time: 1, camera, above: 1.7, air: sky({}) } as unknown as Frame;
	};

	test('nothing is built before somebody is near', () => {
		const renderer = new Proxy({}, { get: () => expect.unreachable('built too early') });
		const kit = { baked, height, renderer, scene: new Group() } as unknown as Kit;
		const part = southWalk(kit);
		part.update!(frame(0, -1200, 10));
		expect(part.object.children.length).toBe(0);
	});

	test('paths, things and plants keep to a phone', () => {
		const paths = shapeOf([...skinsOf(site.ways), ...tracksOf(site)], site.floor);
		expect(paths.index!.count / 3).toBeLessThan(75_000);
		const things = new Things(list);
		let [calls, most] = [0, 0];
		for (const s of [300, 1010, 1690]) {
			const [x, z] = placeAt(s, 50);
			things.update(frame(x, z, site.floor.at(x, z) + 1.7));
			const seen = things.object.children.filter((m) => m.visible) as InstancedMesh[];
			calls = Math.max(calls, seen.length);
			const triangles = seen.reduce((sum, m) => {
				const g = m.geometry;
				return sum + (m.count * (g.index?.count ?? g.getAttribute('position').count)) / 3;
			}, 0);
			most = Math.max(most, triangles);
		}
		expect(calls).toBeLessThan(28);
		expect(most).toBeLessThan(260_000);
		things.dispose();
		expect(Object.keys(KINDS).length).toBeGreaterThan(10);
	});

	test('undergrowth keeps off paths, steps and water', () => {
		const { herb, bush } = sowing(site, baked.props.arrays as Arrays);
		let [herbs, bushes] = [0, 0];
		for (let s = 60; s < 1900; s += 3)
			for (const side of [1, -1])
				for (let v = 14; v < 90; v += 1.7) {
					const [x, z] = placeAt(s, side * v);
					const luck = (k: number) =>
						Math.abs(Math.sin(s * 12.9 + v * 78.2 + k * 37.7) * 43758.5) % 1;
					const [h, b] = [herb(x, z, luck), bush(x, z, luck)];
					if (h) herbs++;
					if (b) bushes++;
					if (!h && !b) continue;
					expect(site.near.off(x, z)).toBeGreaterThan(b ? 1.2 : 0.1);
					// Only willows on the islands stand on gravel the next flood will reach.
					const low = b && scrubAt(s, side * v) > 0.15 ? 0.17 : 0.4;
					expect(site.floor.dry(x, z) ?? 1).toBeGreaterThan(low);
				}
		expect(herbs).toBeGreaterThan(2000);
		expect(bushes).toBeGreaterThan(300);
	});
});
