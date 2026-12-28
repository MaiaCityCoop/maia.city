// The Eisbach wave of a phone's city comes by itself when somebody goes there, grown beside the page,
// and goes again: the place with its water, and its people with the board one can take.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { waveSites } from '../engine/eisbach/sites';
import { waveSeam } from '../engine/eisbach/seam';
import type { Guests } from '../engine/guest';
import type { Offers } from '../engine/move/offers';
import type { Surfing } from '../engine/play/surf/ride/surfing';
import { builders } from '../engine/stream/builders';
import { hire } from '../engine/stream/helper';
import { listsIn } from '../engine/stream/helper';
import type { Season, World } from '../film/types';
import { NOON, openPage, type Page, Town } from './stream-lake-town';
import { visits } from './stream-lake-visits';

const WAVE = [913, -683] as const;
let page: Page;
beforeAll(async () => void (page = await openPage()), 120_000);
afterAll(() => page?.close());
const ask = hire(undefined, builders).ask.wave;
/** The finest bodies are grown by the worker (builders.ts), beside the picture. There is none here, so
 * they wait until the picture is done: what they cost is no part of it. */
const beside: typeof ask = Object.create(ask, {
	close: {
		value: async (row: Parameters<typeof ask.close>[0]) => {
			await null;
			return ask.close(row);
		}
	}
});

test('its pieces are told apart by weight, and nothing of it is wanted far away', () => {
	const [place, folk] = waveSites(ask);
	const bytes = [place!, folk!].reduce((sum, { weight }) => sum + weight.card, 0);
	expect(bytes).toBeLessThanOrEqual(21e6);
	for (const { reach } of [place!, folk!])
		expect(reach({ x: 0, y: 512, z: 40, above: 1.7 } as never)).toBeLessThan(700);
	expect(waveSeam.uWaveThere.value).toBe(0);
});

test('what is grown beside the page comes in small pieces and in lists that change hands', async () => {
	let [steps, it] = [0, await ask.grit()];
	while (it === null) [steps, it] = [steps + 1, await ask.grit()];
	expect(steps).toBeGreaterThan(2);
	expect(listsIn(it).length).toBe(1);
	// Asked again it begins anew: nothing of the last time is kept.
	expect(await ask.grit()).toBeNull();
});

test('it comes and goes three times without a trace, and holds nobody up', async () => {
	await visits(page, waveSites(beside), {
		most: { card: 21e6, page: 9e6 },
		looks: [{ spot: WAVE }, { spot: [905.5, -676] }, { spot: [930, -720] }],
		there: (town) => {
			expect([waveSeam.uWaveThere.value, town.stood.has('Eisbach wave')]).toEqual([1, true]);
			expect(town.there).toEqual(['eisbach', 'people']);
		}
	});
	expect(waveSeam.uWaveThere.value).toBe(0);
}, 600_000);

test('the leaves turn when the year does, while one stands there', async () => {
	const town = new Town(page, waveSites(ask));
	const leaves = () => {
		let count = 0;
		town.scene.traverse((it) => {
			if (it.name === 'leaves')
				count = (it as never as { geometry: { instanceCount: number } }).geometry.instanceCount;
		});
		return count;
	};
	const seasons: Season[] = ['summer', 'winter'];
	const seen: number[] = [];
	for (const season of seasons) {
		await town.looks(WAVE, { world: { ...NOON!, season } as World });
		// Another season's leaves are grown beside the page and arrive a moment later.
		for (let k = 0; k < 400; k++) await town.picture({ ...NOON!, season } as World);
		seen.push(leaves());
	}
	expect(seen[0]).toBeGreaterThan(10_000);
	expect(seen[1]).toBeLessThan(seen[0]! * 0.9);
	town.dispose();
}, 300_000);

test('whoever comes there can take the board, and nobody can once it has gone', async () => {
	const town = new Town(page, waveSites(ask));
	const boards: Surfing[] = [];
	const guests = {
		surfs: (surfing: Surfing) => {
			boards.push(surfing);
			return () => void boards.splice(0);
		}
	} as unknown as Guests;
	await town.looks(WAVE);
	const leave = (town.standing.parts as Offers[]).flatMap(({ joins }) =>
		joins ? [joins(guests)] : []
	);
	expect(boards.length).toBe(1);
	expect(boards[0]!.phase).toBe('none');
	for (const go of leave) go();
	expect(boards.length).toBe(0);
	town.dispose();
}, 300_000);
