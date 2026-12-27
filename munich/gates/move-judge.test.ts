// The judge over whoever moves knows only the map. A gateway that was cut through a house is open
// to them; every wall that still stands beside it is not.
import { beforeAll, describe, expect, test } from 'bun:test';
import { bakedIn, type Outline } from '../city/outlines';
import { openPassages } from '../engine/landmarks/passages';
import { Judge } from '../engine/move/trial/judge';
import { floorAt, placeIn, type WayIn, waysIn } from '../engine/yards/plan';
import { outlines } from './read';

/** Metres over the floor at which one is looked at, and those of one step. */
const [UP, STEP] = [1, 0.3];
/** Metres before a mouth and behind it that belong to the way: the cut reaches a little further. */
const MOUTH = 0.1;

describe('the judge at the gateways of the yards', () => {
	let judge: Judge;
	let ways: readonly WayIn[];
	let opened: readonly Outline[];

	beforeAll(() => {
		const { list } = outlines();
		openPassages(list);
		judge = new Judge(list);
		const by = new Map(list.map((o) => [o.i, o]));
		// Houses whose place a model takes are not cut.
		ways = waysIn(bakedIn(list)!).filter((w) => w.houses.every((i) => by.get(i)?.walls));
		opened = list.filter((o) => o.walls && !o.bottom);
	});

	const at = (way: WayIn, t: number, s: number) => {
		const [x, z] = placeIn(way, t, s);
		return { x, y: floorAt(way, t) + UP, z };
	};

	test('lets one walk in from the street and out into the yard', () => {
		const wrong: string[] = [];
		for (const way of ways)
			for (const s of [-0.4, 0, 0.4])
				for (let t = -MOUTH; t < way.length + MOUTH; t += STEP) {
					const side = s * (way.wide - 0.6);
					const next = Math.min(t + STEP, way.length + MOUTH);
					const why = judge.through(at(way, t, side), at(way, next, side));
					if (why) wrong.push(`way ${way.id} at ${t.toFixed(1)}: ${why}`);
				}
		expect(ways.length).toBeGreaterThan(1000);
		expect(wrong).toEqual([]);
	});

	test('catches whoever leaves a gateway through the wall beside them', () => {
		const free = ways.filter((way) =>
			[-1, 1].some((k) => {
				const t = way.length / 2;
				const face = (way.wide / 2) * k;
				return !judge.through(at(way, t, face - 0.2 * k), at(way, t, face + 0.2 * k));
			})
		);
		expect(free.map((w) => w.id)).toEqual([]);
	});

	test('catches whoever walks through any wall that still stands', () => {
		const free: string[] = [];
		for (const { i, base, top, walls } of opened)
			for (let k = 0; k < walls!.length; k += 4) {
				const [ax, az, bx, bz] = [walls![k]!, walls![k + 1]!, walls![k + 2]!, walls![k + 3]!];
				const long = Math.hypot(bx - ax, bz - az);
				if (long < 0.5) continue;
				const [nx, nz] = [((bz - az) / long) * 0.1, ((ax - bx) / long) * 0.1];
				const [x, y, z] = [(ax + bx) / 2, base + Math.min(UP, top / 2), (az + bz) / 2];
				const [here, there] = [
					{ x: x - nx, y, z: z - nz },
					{ x: x + nx, y, z: z + nz }
				];
				if (!judge.through(here, there) || !judge.through(there, here)) free.push(`${i}: ${k / 4}`);
			}
		expect(opened.length).toBeGreaterThan(1000);
		expect(free).toEqual([]);
	});
});
