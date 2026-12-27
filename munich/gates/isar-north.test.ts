// The walk along the Isar north of the Ludwigsbrücke: both banks inside it along the whole way, a
// real slope with level paths, no step where it meets the city, nothing in the ground, in the air,
// on a path or in the water, and a price a phone can pay.
import { beforeAll, describe, expect, test } from 'bun:test';
import { Box3, type BufferAttribute, MeshBasicMaterial, Vector3 } from 'three';
import { type HeightAt, heightField, type HeightMeta } from '../city/height';
import { type Outline, readOutlines } from '../city/outlines';
import { onBenches, pathsOf, roundsOf, stops } from '../engine/isar/north/folk';
import { furniture } from '../engine/isar/north/furniture';
import { tablesIn } from '../engine/isar/north/garden';
import { CROPS, plantsIn } from '../engine/isar/north/growth';
import { LIES, soft, STEP } from '../engine/isar/north/grid';
import { atWalk, between, GARDEN, HOME, PONDS, SLOPE, toRing } from '../engine/isar/north/plan';
import { laidFlat } from '../bake/flat';
import { inLake, treesHere } from '../engine/lake/seam';
import { landWith, openWalk, type Walk, walked, walkOf } from '../engine/isar/north/opened';
import { Sheet } from '../engine/isar/north/sheet';
import { STANDING } from '../engine/isar/north/stand';
import { Clay } from '../engine/landmarks/kit/clay';
import { nothing } from '../engine/meadow/contract';
import { shadesOf } from '../engine/opening';
import type { Baked } from '../engine/parts';
import { bridged, onDeck } from '../engine/riverside/decks';
import type { WaterMeta } from '../engine/water/file';
import { Sheet as River } from '../engine/water/sheet';
import { asset } from './read';

let plain: HeightAt;
let height: HeightAt;
let walk: Walk;
let sheet: Sheet;
let baked: Baked;
let houses: Outline[];
let river: River;

beforeAll(() => {
	const { meta, arrays } = asset<HeightMeta>('terrain');
	plain = heightField(meta, arrays.cm as Int16Array);
	height = walked(plain);
	const names = ['ground', 'streets', 'props', 'buildings', 'water'];
	baked = Object.fromEntries(names.map((name) => [name, asset(name)])) as unknown as Baked;
	houses = readOutlines(baked.buildings.arrays);
	for (const _ of openWalk(height, baked, houses, shadesOf(baked)));
	walk = walkOf(height)!;
	river = new River(baked.water!.meta as WaterMeta, baked.water!.arrays, height);
	sheet = all(Sheet.grow(walk.land, walk.wood, new MeshBasicMaterial()));
}, 120_000);

/** Every point of the walk's grid that this folder draws. */
function each(visit: (i: number, x: number, z: number) => void): void {
	const { grid } = walk.land;
	grid.each((i, c, r) => {
		if (soft(grid.lies[i]!)) visit(i, c * STEP, r * STEP);
	});
}

describe('the land', () => {
	test('both banks belong to the walk, from one end to the other', () => {
		const { grid } = walk.land;
		for (let r = Math.ceil(HOME.at(-1)![0] / STEP) + 2; r * STEP < 540; r += 5) {
			const [, west, east] = between(HOME, r * STEP) as [number, number, number];
			// The river itself: no brook and no pond is sixteen metres wide.
			const wet: number[] = [];
			let run: number[] = [];
			for (let c = Math.ceil(west / STEP); c * STEP < east; c++)
				if (grid.lies[grid.index(c, r)] === LIES.water) run.push(c * STEP);
				else {
					if (run.length > 8) wet.push(...run);
					run = [];
				}
			expect(wet.length).toBeGreaterThan(10);
			// Where a street runs right along the wall, the wall is all there is of a bank.
			for (const x of [Math.min(...wet) - 12, Math.max(...wet) + 12])
				expect(atWalk(x, r * STEP) || !soft(grid.lies[grid.index(x / STEP, r)] ?? 0)).toBe(true);
		}
	});

	test('the high bank is a slope and no ramp', () => {
		for (let z = -1100; z < 0; z += 100) {
			const [, , foot, crest] = between(SLOPE, z) as [number, number, number, number];
			let most = 0;
			for (let x = foot; x < crest; x += 4)
				most = Math.max(most, (height(x + 8, z) - height(x, z)) / 8);
			expect(most).toBeGreaterThan(0.22);
			expect(most).toBeLessThan(1.3);
		}
	});

	test('it meets streets, houses and the water at the height they have', () => {
		const { hard, wet } = walk.land.grid;
		each((i, x, z) => {
			if (hard[i]! > 20 && wet[i]! > 10) return;
			expect(Math.abs(height(x, z) - plain(x, z))).toBeLessThan(0.3);
		});
	});

	test('no pond stands on a hill of its own', () => {
		for (const [x, z] of PONDS)
			for (let k = 0; k < 12; k++) {
				const [dx, dz] = [Math.cos(k * 0.524) * 22, Math.sin(k * 0.524) * 22];
				expect(plain(x, z) - height(x + dx, z + dz)).toBeLessThan(2.6);
			}
	});

	test('paths lie level from edge to edge', () => {
		let [good, all] = [0, 0];
		for (const { line, half, steps } of walk.land.ways) {
			if (steps) continue;
			for (let k = 1; k < line.length; k++) {
				const [a, b] = [line[k - 1]!, line[k]!];
				const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
				if (long < 3 || !atWalk(a[0], a[1], 6)) continue;
				const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
				const [nx, nz] = [((b[1] - a[1]) / long) * half * 0.8, ((a[0] - b[0]) / long) * half * 0.8];
				all++;
				if (Math.abs(height(x + nx, z + nz) - height(x - nx, z - nz)) < half * 0.2) good++;
			}
		}
		expect(good / all).toBeGreaterThan(0.93);
	});
});

describe('the ground', () => {
	test('is one mesh of a fair size, wherever one stands', () => {
		for (const eye of [
			[1100, -10, 400],
			[1580, -12, -900],
			[2000, -20, -1900],
			[1500, 60, -500]
		] as const) {
			sheet.look(new Vector3(...eye));
			expect(sheet.triangles).toBeLessThan(125_000);
			expect(sheet.triangles).toBeGreaterThan(40_000);
		}
	});

	test('paths are bare, lawns are green, and no wood is a bare plain', () => {
		const out = nothing();
		let [bare, grown, all] = [0, 0, 0];
		const { aside, grid } = walk.land;
		each((i, x, z) => {
			if (!atWalk(x, z)) return;
			const { edge } = walk.green(x, z, out);
			if (aside[i]! < -0.8) expect(edge).toBeLessThan(0);
			if (aside[i]! < 2 || grid.hard[i]! < 30 || grid.wet[i]! < 30) return;
			if (walk.wood(x, z) < 0.05 && grid.lies[i] === LIES.lawn) {
				all++;
				if (edge > 1) grown++;
			} else if (edge < 0) bare++;
		});
		expect(grown / all).toBeGreaterThan(0.95);
		expect(bare).toBeGreaterThan(1000);
	});
});

describe('the woods', () => {
	test('stand as dense as they are, off paths, streets and water, in the map as in the shade', () => {
		const { at, trees } = baked.props.arrays as { at: Int32Array; trees: Uint16Array };
		expect(trees.length / 3).toBe(walk.trees.length);
		const known = (asset('props').arrays.trees as Uint16Array).length / 3;
		const own = walk.trees.slice(known);
		expect(own.length).toBeGreaterThan(1500);
		expect(own.length).toBeLessThan(3500);
		own.forEach(({ x, z, tall }, k) => {
			const i = (known + k) * 3;
			expect([at[i], at[i + 1]! / 100, at[i + 2]! / 100]).toEqual([0, x, z]);
			expect(trees[i + 1]! / 10).toBeCloseTo(tall, 0);
			expect(walk.land.toPath(x, z)).toBeGreaterThan(1.4);
			expect(walk.land.read(walk.land.grid.wet, x, z, 250)).toBeGreaterThan(9);
		});
		// The first thing after the trees is no tree.
		expect(at[trees.length]).not.toBe(0);
	});
});

describe('the river', () => {
	test('no blade of grass stands in the water, and lawns come down to it', () => {
		const out = nothing();
		const { grid } = walk.land;
		let [wet, worst, lawn, near] = [0, -Infinity, 0, 0];
		grid.each((i, c, r) => {
			const [x, z] = [c * STEP, r * STEP];
			if (!atWalk(x, z, 4)) return;
			if (grid.lies[i] === LIES.water && grid.soak[i] === 16) {
				wet++;
				worst = Math.max(worst, walk.green(x, z, out).edge);
			} else if (grid.lies[i] === LIES.lawn && grid.wet[i]! <= 28 && walk.land.aside[i]! > 2) {
				near++;
				if (walk.green(x, z, out).edge > 0) lawn++;
			}
		});
		expect(wet).toBeGreaterThan(20_000);
		expect(worst).toBeLessThan(0);
		expect(lawn / near).toBeGreaterThan(0.6);
	});
});

/** Metres a place lies inside the river's own mesh, where the walk's ground is cut away. */
const inside = (x: number, z: number): number => (river.read(x, z) ? river.here.edge : -12);

describe('where the river draws its own gravel and its own banks', () => {
	test('no ground and no tree of the walk hangs over it, and blades stand on its banks', () => {
		const out = nothing();
		const blades = landWith(height, height);
		let [soft_, hung] = [0, 0];
		each((_, x, z) => {
			if (atWalk(x, z) && inside(x, z) > 0) soft_++;
		});
		expect(soft_).toBe(0);
		for (let z = -2500; z < 620; z += 7.3) {
			const [, west, east] = between(HOME, z) as [number, number, number];
			for (let x = west; x < east; x += 0.9)
				if (inside(x, z) > 0.05 && walk.green(x, z, out).edge > 0) {
					const { level, bed } = river.here;
					hung++;
					expect(bed).toBeGreaterThan(0.3);
					expect(Math.abs(blades(x, z) - level - bed)).toBeLessThan(0.12);
				}
		}
		expect(hung).toBeGreaterThan(500);
		const known = (asset('props').arrays.trees as Uint16Array).length / 3;
		for (const { x, z } of walk.trees.slice(known)) expect(inside(x, z)).toBeLessThan(-1);
	});

	test('nor a bench, a blanket or a bush', () => {
		const { things, camps } = stuff();
		for (const { kind, x, z } of things)
			if (kind !== 'block' && kind !== 'railing') expect(inside(x, z)).toBeLessThan(0);
		for (const { x, z } of camps) expect(inside(x, z)).toBeLessThan(0);
		for (const crop of CROPS)
			for (let z = -2500; z < 600; z += crop.cell) {
				const [, west, east] = between(HOME, z) as [number, number, number];
				for (let x = west; x < east; x += crop.cell) {
					const list = plantsIn(walk, crop, Math.floor(x / crop.cell), Math.floor(z / crop.cell));
					for (let k = 0; k < list.length; k += 8)
						expect(inside(list[k]!, list[k + 2]!)).toBeLessThan(-0.7);
				}
			}
	}, 60_000);
});

describe('the undergrowth', () => {
	test('stands on the land, off the paths and out of the water, and thick in the woods', () => {
		const { land } = walk;
		for (const crop of CROPS) {
			let many = 0;
			for (let z = -2500; z < 600; z += crop.cell * 3) {
				const [, west, east] = between(HOME, z) as [number, number, number];
				for (let x = west; x < east; x += crop.cell) {
					const [i, j] = [Math.floor(x / crop.cell), Math.floor(z / crop.cell)];
					const list = plantsIn(walk, crop, i, j);
					for (let k = 0; k < list.length; k += 8) {
						const [px, py, pz] = [list[k]!, list[k + 1]!, list[k + 2]!];
						many++;
						expect(Math.abs(py + 0.03 - land.at(px, pz))).toBeLessThan(0.05);
						expect(land.toPath(px, pz)).toBeGreaterThan(0.2);
						expect(land.read(land.grid.wet, px, pz, 250)).toBeGreaterThan(9);
					}
				}
			}
			expect(many).toBeGreaterThan(crop.kind === 'herb' ? 20_000 : 1500);
		}
	}, 30_000);
});

/** What a generator hands back at its end. */
function all<T>(making: Generator<unknown, T>): T {
	let next = making.next();
	while (!next.done) next = making.next();
	return next.value;
}
const stuff = () => all(furniture(walk, baked));

/** Whether a point lies in a ring. */
function within(ring: readonly (readonly number[])[], x: number, z: number): boolean {
	let odd = false;
	ring.forEach(([ax, az], i) => {
		const [bx, bz] = ring[(i + ring.length - 1) % ring.length]!;
		if (az! > z !== bz! > z && x < ((bx! - ax!) * (z - az!)) / (bz! - az!) + ax!) odd = !odd;
	});
	return odd;
}

describe('what stands and lies there', () => {
	test('is on the land, off the paths, out of the water and in no house', () => {
		const { things, camps } = stuff();
		const { land } = walk;
		const near = houses.filter(({ ring }) => ring.some(([x, z]) => atWalk(x, z)));
		for (const { kind, x, y, z } of things) {
			expect(land.read(land.grid.wet, x, z, 250)).toBeGreaterThan(3);
			if (kind === 'block' || kind === 'railing') continue;
			expect(Math.abs(y - land.at(x, z))).toBeLessThan(0.1);
			if (kind !== 'bag' && kind !== 'left') expect(land.toPath(x, z)).toBeGreaterThan(-0.3);
			for (const { ring } of near) if (within(ring, x, z)) expect([kind, x, z]).toEqual([]);
		}
		expect(camps.length).toBeGreaterThan(200);
	});

	test('benches are never far, on neither bank', () => {
		const seats = stuff().things.filter((t) => t.kind === 'bench');
		for (const line of stops(walk.land).slice(0, 2))
			for (const [x, z] of line)
				expect(Math.min(...seats.map((s) => Math.hypot(s.x - x, s.z - z)))).toBeLessThan(190);
	});

	test('steps rise by a hand each, and nobody falls off them', () => {
		const steps = stuff().things.filter((t) => t.kind === 'block');
		expect(steps.length).toBeGreaterThan(100);
		for (const { x, y, z } of steps) expect(Math.abs(y - height(x, z))).toBeLessThan(0.4);
	});

	test('tables stand in the garden of the Muffathalle, clear of trunks and of one another', () => {
		const list = tablesIn(walk);
		expect(list.length).toBeGreaterThan(15);
		list.forEach((t, i) => {
			expect(toRing(GARDEN, t.x, t.z)).toBeLessThan(-0.5);
			for (const o of list.slice(i + 1))
				expect(Math.hypot(t.x - o.x, t.z - o.z)).toBeGreaterThan(2.2);
		});
	});

	test('the Angel of Peace is 38 metres high, the chimney of the Muffatwerk 50', () => {
		const high = STANDING.map((model) => {
			const clay = new Clay(0);
			model.make(clay, height);
			const box = new Box3().setFromBufferAttribute(
				clay.geometry().getAttribute('position') as BufferAttribute
			);
			return box.max.y - height(...(model.at as [number, number]));
		});
		expect(Math.abs(high[0]! - 38)).toBeLessThan(1);
		expect(Math.abs(high[1]! - 50)).toBeLessThan(1);
	});
});

describe('the people', () => {
	const rounds = () => all(roundsOf(pathsOf(baked.streets), walk, bridged(height)));
	test('come along the whole of both banks, dry and round every trunk', () => {
		const { at } = rounds();
		const { land, trunks } = walk;
		for (let i = 0; i < at.length; i += 4) {
			const [x, z] = [at[i]!, at[i + 2]!];
			if (!onDeck(x, z)) expect(land.read(land.grid.wet, x, z, 250)).toBeGreaterThan(2);
			for (const t of trunks.near(x, z)) expect(Math.hypot(t.x - x, t.z - z)).toBeGreaterThan(0.6);
		}
		for (const line of stops(walk.land).slice(0, 2)) {
			let met = 0;
			for (const [x, z] of line)
				for (let i = 0; i < at.length; i += 4)
					if (Math.hypot(at[i]! - x, at[i + 2]! - z) < 40) {
						met++;
						break;
					}
			expect(met / line.length).toBeGreaterThan(0.85);
		}
	});

	test('sit on benches at the height of the seat and look where the bench looks', () => {
		const { things } = stuff();
		const guests = onBenches(things);
		expect(guests.length).toBeGreaterThan(60);
		for (const { person } of guests) {
			const own = things.find(
				(t) => t.kind === 'bench' && Math.hypot(t.x - person.x, t.z - person.z) < 0.5
			)!;
			const [ax, az] = [Math.sin(own.turn ?? 0), Math.cos(own.turn ?? 0)];
			expect(ax * Math.sin(person.heading) - az * Math.cos(person.heading)).toBeGreaterThan(0.9);
		}
	});
});

describe('what the neighbours bring to the walk', () => {
	test('the lake sends no tree beyond its own ground, where it would hang in the air', () => {
		const trees = treesHere();
		expect(trees.length).toBeGreaterThan(3000);
		expect(trees.every(({ x, z }) => inLake(x, z))).toBe(true);
	});

	test('no long thin piece of a street stands on its edge', () => {
		const { arrays } = baked.ground;
		const flat = laidFlat(arrays, plain);
		expect(flat.filter((v, i) => v !== arrays.index![i]).length).toBeLessThan(300);
	});

	test('no house is all roof: there is room for a door under it', () => {
		const info = baked.buildings.arrays.info as Float32Array;
		let sunk = 0;
		for (let i = 0; i < info.length; i += 6) {
			const [bottom, eaves, top] = [info[i + 1]!, info[i + 2]!, info[i + 3]!];
			if (bottom < 1 && top - eaves > 1 && top - bottom > 4 && eaves - bottom < 2) sunk++;
		}
		// Three are parts of a larger house and lean on it.
		expect(sunk).toBeLessThan(4);
	});
});
