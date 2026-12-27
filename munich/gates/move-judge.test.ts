// The judge over whoever moves knows only the map: a gateway through a house is open to them, and
// everything beside, over and round it is still a wall.
import { beforeAll, describe, expect, test } from 'bun:test';
import type { Outline } from '../city/outlines';
import { openPassages } from '../engine/landmarks/passages';
import { Judge } from '../engine/move/trial/judge';
import { type WayIn, waysIn } from '../engine/yards/plan';
import { bakedIn } from '../city/outlines';
import { outlines } from './read';

const UP = 1;

describe('the judge at the gateways of the yards', () => {
	let judge: Judge;
	let ways: readonly WayIn[];
	let by: Map<number, Outline>;

	beforeAll(() => {
		const { list } = outlines();
		openPassages(list);
		judge = new Judge(list);
		ways = waysIn(bakedIn(list)!);
		by = new Map(list.map((o) => [o.i, o]));
	});

	test('lets one through', () => {
		expect(ways.length).toBeGreaterThan(100);
	});
});
