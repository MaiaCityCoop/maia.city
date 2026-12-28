// The lake of a phone's city comes by itself when somebody goes there, in pieces, and goes again.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { type Rung, split, withLake } from '../engine/pocket';
import { PARTS } from '../engine/parts';
import { seam } from '../engine/lake/seam';
import { hiring } from '../engine/guest/kinds/water/hire';
import { lakeSites } from '../engine/lake/sites';
import { coming, streams } from '../engine/stream/budget';
import { plus } from '../engine/stream/contract';
import type { TileFiles } from '../engine/stream/houses';
import { onDisk } from '../film/weight/count';
import { openPage, type Page, Town } from './stream-lake-town';
import { visits } from './stream-lake-visits';

type Few = { rung?: Rung; lake?: string; tiles?: TileFiles };
const files: Few = { rung: 'pocket', tiles: { houses: {} }, lake: 'lake.bin' };
const [LAKE, SOUTH] = [
	{ x: 1568, z: -2456 },
	{ x: 0, z: 40 }
];

test('a page that opens at the lake streams like everywhere else', () => {
	for (const eye of [LAKE, SOUTH, undefined]) {
		const has = withLake(files, eye);
		expect(has.lake).toBeUndefined();
		expect(has.tiles?.lake).toBe('lake.bin');
		expect(streams(has)).toBe(true);
		expect(coming(has).has('lake and Seehaus')).toBe(true);
		// Whoever walks learns of its bodies when it comes, and the map's trees make room.
		const { left } = split(PARTS, eye ?? SOUTH, 'pocket', coming(has));
		expect(left.has('lake and Seehaus')).toBe(true);
	}
	// A computer and a small city without tiles have the lake as before, where they had it.
	expect(withLake({ lake: 'lake.bin' }, SOUTH).lake).toBe('lake.bin');
	expect(withLake({ lake: 'lake.bin', rung: 'pocket' }, LAKE).lake).toBe('lake.bin');
	expect(withLake({ lake: 'lake.bin', rung: 'pocket' }, SOUTH).lake).toBeUndefined();
	expect(withLake({ ...files, rung: 'bare' }, LAKE).lake).toBeUndefined();
});

let page: Page;
beforeAll(async () => void (page = await openPage()), 120_000);
afterAll(() => page?.close());

test('its file is fetched when somebody comes near, and not before', async () => {
	const { fetch } = globalThis;
	const asked: string[] = [];
	const spy = (...given: Parameters<typeof fetch>) => {
		asked.push(String(given[0]));
		return fetch(...given);
	};
	globalThis.fetch = spy as typeof fetch;
	try {
		const town = new Town(page, lakeSites(onDisk().lake, hiring));
		for (const spot of [
			[0, 40],
			[911, -680],
			[1149, -1388]
		] as const)
			await town.looks(spot);
		expect(asked).toEqual([]);
		expect(town.there).toEqual([]);
		await town.looks([1568, -1800]);
		expect(asked.length).toBe(1);
		expect(town.there).toContain('lake');
		expect(seam.uLakeThere.value).toBe(1);
		await town.looks([0, 40]);
		expect(town.there).toEqual([]);
		expect(seam.uLakeThere.value).toBe(0);
		town.dispose();
	} finally {
		globalThis.fetch = fetch;
	}
}, 240_000);

test('all of it together: under its weight, in small pieces, and gone without a trace three times', async () => {
	const sites = lakeSites(onDisk().lake, hiring);
	// No more than its pieces say of themselves.
	const most = sites.reduce((sum, { weight }) => plus(sum, weight), { card: 0, page: 0 });
	expect(most).toEqual({ card: 44e6, page: 20e6 });
	await visits(page, sites, {
		most,
		looks: [
			{ spot: [1630, -2545] },
			{ spot: [1700, -2560] },
			{ spot: [1670, -2650] },
			{ spot: [1430, -2300] },
			{ spot: [1580, -2120] }
		],
		// Its lawn is a piece of the city's own meadow while it stands.
		there: () => expect(page.meadow.laid().blades).toBeGreaterThan(1000)
	});
	expect(page.meadow.laid()).toEqual({ blades: 0, flowers: 0 });
}, 600_000);
