// The S-Bahn at Ostbahnhof comes by itself when one goes there, with the trains of that hour, and
// leaves nothing when one has gone.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { InstancedMesh } from 'three';
import { NOON, openPage, type Page, type Town } from './stream-town';
import { visits } from './stream-visits';

const NAME = 'S-Bahn at Ostbahnhof';
let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

/** Carriages that stand or run there now. */
function carriages(town: Town): number {
	let sum = 0;
	town.scene.traverse((it) => {
		if (it.name === 'train bodies') sum += (it as InstancedMesh).count;
	});
	return sum;
}

test('it comes, is no heavier than it said, and goes without a trace, three times', async () => {
	await visits(page, NAME, {
		// In the rush hour the trains are longest.
		looks: [{ world: NOON }, { world: { hour: 17.2, season: 'winter', weather: 'snow' } }],
		there: (town) => expect(carriages(town)).toBeGreaterThan(8)
	});
}, 120_000);
