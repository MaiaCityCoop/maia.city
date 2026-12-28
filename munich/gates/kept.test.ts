// What a walking page keeps all day long is kept in plain numbers, or worked out when it is asked
// for. It has to say exactly what the lists of objects said that stood there before: these are kept
// here, as they were, and asked beside the new ones.
import { beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import {
	hungOver,
	type Outline,
	type Ring,
	readOutlines,
	restOutlines,
	Walls,
	within
} from '../city/outlines';
import type { Arrays } from '../city/pack';
import { Kerb } from '../engine/guest/kerb';
import { remember } from '../engine/lake/life/ways/known';
import { openPassages } from '../engine/landmarks/passages';
import { wallsOf } from '../engine/move/solids';
import { lanesOf } from '../engine/move/street';
import { along, Near, type Sample } from '../engine/traffic/network/near';
import type { Spot } from '../engine/traffic/network/paths';
import type { Plan } from '../engine/traffic/network/plan';
import type { World } from '../engine/traffic/sim/world';
import { chance } from '../engine/traffic/sim/kinds';
import { pointOf, pointsOf, rest } from '../engine/traffic/network/rested';
import { asset } from './read';
import { plan as planned } from './solid/town';

setDefaultTimeout(200000);

let plan: Plan;
beforeAll(() => {
	plan = planned();
});

const spot: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
type Asked = Pick<Near, 'around'>;

/** Every place of every lane, link and track, a step of a metre and a half apart. */
function everyLane(): Near {
	const near = new Near();
	const { paths, lanes, routes, rails, net } = plan;
	for (let path = 0; path < rails + routes.length; path++) {
		if (path >= lanes && path < rails && net.links[path - lanes]!.hidden) continue;
		const n = Math.max(1, Math.ceil(paths.length[path]! / 1.5));
		for (let k = 0; k <= n; k++) {
			const s = (k / n) * paths.length[path]!;
			paths.at(path, s, spot);
			near.add({ path, s, ...spot });
		}
	}
	return near;
}

/** Every second metre of every lane, for whoever stops beside it. */
function everyKerb(): Near {
	const near = new Near(7.3);
	const { paths, net } = plan;
	for (const lane of net.lanes)
		for (let s = 1; s < paths.length[lane.id]!; s += 2) {
			paths.at(lane.id, s, spot);
			near.add({ path: lane.id, s, x: spot.x, z: spot.z, dx: spot.dx, dz: spot.dz });
		}
	return near;
}

const told = ({ path, s, x, z, dx, dz }: Sample) => [path, s, x, z, dx, dz].join(' ');
const answers = (of: Asked, x: number, z: number, r: number) => [...of.around(x, z, r)].map(told);

/** Asks both at places on the streets and beside them, all over the city and beyond its edge. */
function alike(now: Asked, before: Near, r: number): number {
	let heard = 0;
	for (let i = 0; i < 6000; i++) {
		const path = Math.floor(chance(i, 1) * plan.lanes);
		plan.paths.at(path, chance(i, 2) * plan.paths.length[path]!, spot);
		const far = i % 50 ? 8 : 5000;
		const x = spot.x + (chance(i, 3) - 0.5) * far;
		const z = spot.z + (chance(i, 4) - 0.5) * far;
		const want = answers(before, x, z, r);
		expect(answers(now, x, z, r)).toEqual(want);
		heard += want.length;
	}
	return heard;
}

test('whoever stands in the road is met by the same places of the same lanes, in the same order', () => {
	expect(alike(lanesOf({ plan } as World), everyLane(), 2.4)).toBeGreaterThan(5000);
});

test('whoever stands at the kerb finds the same lanes beside them, in the same order', () => {
	const kerb = new Kerb(plan) as unknown as { lanes: Asked; rails: Asked };
	expect(alike(kerb.lanes, everyKerb(), 7.3)).toBeGreaterThan(5000);
	const rails = new Near();
	for (const r of plan.routes) for (const q of along(r.line, 0)) rails.add(q);
	const place = ({ x, z }: Sample) => `${x} ${z}`;
	let heard = 0;
	for (const r of plan.routes)
		for (let i = 0; i < r.line.length; i += 9) {
			const [x, z] = r.line[i]!;
			const want = [...rails.around(x + 1, z - 1, 3)].map(place);
			expect([...kerb.rails.around(x + 1, z - 1, 3)].map(place)).toEqual(want);
			heard += want.length;
		}
	expect(heard).toBeGreaterThan(500);
});

test('neither of the two keeps an object for a place', () => {
	const kerb = new Kerb(plan) as unknown as { lanes: object; rails: object };
	for (const kept of [lanesOf({ plan } as World), kerb.lanes, kerb.rails])
		for (const held of Object.values(kept))
			expect(held instanceof Map || Array.isArray(held), 'a list of objects').toBe(false);
});

/** The outlines as pairs of numbers, all of them made at once. */
function everyRing(arrays: Arrays): [number, number][][][] {
	const { rings, points } = arrays as unknown as { rings: Uint16Array; points: Int32Array };
	const all: [number, number][][][] = [];
	let point = 0;
	for (let at = 0; at < rings.length; at += 2 + rings[at + 1]!) {
		const sizes = [...rings.subarray(at + 2, at + 2 + rings[at + 1]!)];
		all.push(
			sizes.map((size) => {
				const from = point;
				point += size;
				return Array.from({ length: size }, (_, k) => [
					points[(from + k) * 2]! / 100,
					points[(from + k) * 2 + 1]! / 100
				]);
			})
		);
	}
	return all;
}

/** How many pairs of numbers hang on the houses of a list. */
const pairsOn = (list: readonly Outline[]): number =>
	list.reduce((n, o) => {
		// Its fields and not its getter, which makes them only when it is asked.
		const { kept, holes = [] } = o as unknown as { kept?: Ring; holes?: Ring[] };
		return n + (Object.hasOwn(o, 'ring') ? o.ring : (kept ?? [])).length + holes.flat().length;
	}, 0);

test('a city that stands keeps its outlines as numbers, and they say the same as before', () => {
	const { arrays } = asset('buildings') as { arrays: Arrays };
	const [list, before] = [readOutlines(arrays), everyRing(arrays)];
	expect(list.map((o) => [o.ring, ...(o.holes ?? [])])).toEqual(before);
	openPassages(list);
	const cut = list.map((o) => o.ring.map(([x, z]): [number, number] => [x, z]));
	expect(cut.filter((ring, i) => ring.length !== before[i]![0]!.length).length).toBeGreaterThan(
		900
	);
	const walls = new Walls(list);
	const asked = Array.from({ length: 20000 }, (_, i) => [
		(chance(i, 1) - 0.5) * 3600,
		(chance(i, 2) - 0.5) * 4800
	]);
	const houses = () =>
		asked.map(([x, z]) =>
			walls
				.at(x!, z!)
				.map((o) => o.i)
				.join()
		);
	const there = houses();
	// One place after the other against every ring of the city takes long: a few hundred will do.
	const slow = asked
		.slice(0, 300)
		.map(([x, z]) => cut.flatMap((r, i) => (within(r, x!, z!) ? list[i]!.i : [])).join());
	restOutlines(list);
	expect(pairsOn(list), 'pairs kept by a city that stands').toBeLessThan(20000);
	expect(houses()).toEqual(there);
	const over = new Set(hungOver(list).map((o) => o.i));
	slow.forEach((is, i) => {
		if (!there[i]!.split(',').some((h) => over.has(Number(h)))) expect(there[i]!).toBe(is);
	});
	expect(list.map((o) => o.ring)).toEqual(cut);
});

test('the walls one bumps into are the edges a ring does not run back along', () => {
	const name = (a: number[], b: number[]) => `${a[0]},${a[1]},${b[0]},${b[1]}`;
	const { arrays } = asset('buildings') as { arrays: Arrays };
	const list = readOutlines(arrays);
	openPassages(list);
	let gone = 0;
	for (const { ring } of list) {
		const next = (k: number) => ring[(k + 1) % ring.length]!;
		const there = new Set(ring.map((a, k) => name(a, next(k))));
		const want = ring.flatMap((a, k) => {
			const b = next(k);
			return (a[0] === b[0] && a[1] === b[1]) || there.has(name(b, a)) ? [] : [...a, ...b];
		});
		expect(wallsOf(ring)).toEqual(want);
		gone += ring.length - want.length / 4;
	}
	expect(gone).toBeGreaterThan(1000);
});

test('the lines of a plan that stands are numbers, and whoever asks gets the same pairs', () => {
	const pair = (_: unknown, k: number): [number, number] => [
		chance(k, 5) * 1e3 - 40,
		-chance(k, 6)
	];
	const line = Array.from({ length: 40 }, pair);
	const [was, lane] = [line.map((p) => [...p]), { id: 3, line }];
	const out = { x: 0, z: 0 };
	const reads = () =>
		was.map((_, k) => {
			pointOf(lane, k, out);
			return [out.x, out.z];
		});
	expect([pointsOf(lane), reads()]).toEqual([40, was]);
	rest([lane, lane]);
	const held = Object.getOwnPropertyDescriptor(lane, 'line')!;
	expect(held.value, 'pairs kept').toBeUndefined();
	expect(lane.line).toEqual(was as [number, number][]);
	expect({ ...lane }).toEqual({ id: 3, line: was as [number, number][] });
	expect([pointsOf(lane), reads()]).toEqual([40, was]);
});

test('birds remember the shore where they have been, and not the whole park', () => {
	const box = { minX: 1100, minZ: -3000, maxX: 1900, maxZ: -2100 };
	const ask = (x: number, z: number) => Math.sin(x / 7) * 9 + Math.cos(z / 11) * 3;
	const [step, wide] = [0.5, Math.ceil((box.maxX - box.minX) / 0.5) + 2];
	const deep = Math.ceil((box.maxZ - box.minZ) / step) + 2;
	/** As it was: an answer at every corner of the grid, read between four of them. */
	const before = (x: number, z: number): number => {
		const [u, v] = [(x - box.minX) / step, (z - box.minZ) / step];
		const [i, j] = [Math.floor(u), Math.floor(v)];
		if (i < 0 || j < 0 || i > wide - 2 || j > deep - 2) return ask(x, z);
		const at = (a: number, b: number) => Math.fround(ask(box.minX + a * step, box.minZ + b * step));
		const a = at(i, j) + (at(i + 1, j) - at(i, j)) * (u - i);
		const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (u - i);
		return a + (b - a) * (v - j);
	};
	let [bytes, wrong] = [0, 0];
	const kept = remember(ask, box, step, (many) => {
		bytes += many;
	});
	// A flock comes and goes along one stretch of the bank; a swallow crosses the whole box and leaves it.
	for (let n = 0; n < 20_000; n++) {
		const far = n % 100 ? 60 : 1100;
		const x = 1500 + (chance(n, 1) - 0.5) * far;
		const z = -2550 + (chance(n, 2) - 0.5) * far;
		if (kept(x, z) !== before(x, z)) wrong++;
	}
	expect(wrong).toBe(0);
	expect(bytes).toBeGreaterThan(0);
	expect(bytes, 'a tenth of the park').toBeLessThan(0.15 * wide * deep * 4);
});
