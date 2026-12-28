// The Hackerbrücke comes by itself with its field of tracks, trains and whoever walks over it; one
// crosses it as before, and nothing of it is left when one has gone.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { at, level, LONG, MIDDLE } from '../engine/hacker/plan';
import { bareOfHacker } from '../engine/hacker/seam';
import { AWAY, listed, NOON, openPage, type Page, type Spot, Town } from './stream-town';
import { visits } from './stream-visits';

const NAME = 'Hackerbrücke';
let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

test('it comes, is no heavier than it said, and goes without a trace, three times', async () => {
	const on = at(LONG / 2, 5.5) as Spot;
	await visits(page, NAME, {
		// What its people wear and carry goes on the shelf of bodies once, and stays there.
		leaves: { card: 0.8e6, page: 1e6 },
		looks: [
			{ spot: on, world: NOON },
			{ spot: on, world: { hour: 17.4, season: 'autumn', weather: 'rain' } },
			{
				spot: [MIDDLE[0] + 30, MIDDLE[1] + 30],
				world: { hour: 20.5, season: 'winter', weather: 'snow' }
			}
		]
	});
}, 240_000);

test('one crosses it, and its platform carries whoever stands below, only while it is there', async () => {
	const town = new Town(page, [listed(NAME)]);
	const { space } = town;
	const land = bareOfHacker(page.kit.height);
	/** The floor under somebody who walks on the pavement, and under somebody beside a track. */
	const floors = (s: number, t: number) => {
		const [x, z] = at(s, t);
		return [space.floor(x, level(s) + 0.3, z), space.floor(x, land(x, z) + 0.3, z)];
	};
	await town.looks(at(LONG / 2, 5.5) as Spot);
	for (let s = 4; s < LONG; s += 10) {
		const [up, down] = floors(s, 5.5);
		expect([s, Math.abs(up! - level(s)) < 0.2]).toEqual([s, true]);
		expect([s, down! < level(s) - 4]).toEqual([s, true]);
	}
	// Its railing holds whoever leans on it.
	const [x, z] = at(LONG / 2, 7.4);
	expect(space.free(x, level(LONG / 2), z, 0.3, 1.7)).toBe(false);
	// So do the foot of an arch, a wall of the bus station and a mast. Their bodies are cut out of what
	// is drawn, whose corners lie on the card alone as soon as one sees it.
	const blocked = () =>
		(
			[
				[4, 4],
				[12, 158],
				[5, 93]
			] as const
		).map(([s, t]) => {
			const [a, b] = at(s, t);
			return !space.free(a, space.height(a, b) + 0.05, b, 0.3, 1.7);
		});
	expect(blocked()).toEqual([true, true, true]);
	await town.looks(AWAY);
	expect(town.space.rooms).toEqual([]);
	expect(blocked()).toEqual([false, false, false]);
	town.stream.dispose();
}, 120_000);
