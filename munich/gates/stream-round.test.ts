// From Marienplatz to every place that streams and back, on foot and in one leap, with all of them
// under the one lid of a phone and nobody pressing a button: each stands there when one arrives, the
// lid holds on every step, and back at Marienplatz nothing is left of any of them.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { PARTS } from '../engine/parts';
import { type PieceName, POT, SITES, type SiteName } from '../engine/stream/budget';
import type { Weight } from '../engine/stream/contract';
import type { World } from '../film/types';
import { calm, listed, NOON, openPage, type Page, type Spot, spotOf, Town } from './stream-town';

const HOME: Spot = [0, 40];
const AUTUMN: World = { hour: 18, season: 'autumn', weather: 'clear' };
type Trip = { to: SiteName; world?: World; with?: readonly PieceName[] };
const TRIPS: readonly Trip[] = [
	{ to: 'viaduct at Candidplatz' },
	{ to: 'S-Bahn at Ostbahnhof' },
	{ to: 'Hackerbrücke' },
	{ to: 'Stadium on Grünwalder Straße', with: ['crowd in the stadium', 'match in the stadium'] },
	{ to: 'Theresienwiese', world: AUTUMN, with: ['Oktoberfest', 'people at the Oktoberfest'] }
];
let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

for (const { to, world = NOON, with: pieces = [] } of TRIPS)
	test(`${to}: there and back, once on foot and twice in a leap, and nothing is left`, async () => {
		const all = PARTS.filter(({ name }) => name in SITES);
		const town = new Town(page, all, { afar: true });
		const { stream, scene, space, stood } = town;
		const spot = spotOf(listed(to));
		const state = () => [scene.children.length, space.rooms.length, [...stood].sort()];
		await town.looks(HOME, { world });
		const before = state();
		const left: Weight[] = [];
		for (let round = 0; round < 3; round++) {
			if (!round) await town.walks(HOME, spot, 12, 1.7, world);
			await town.looks(spot, { world, seconds: 1 });
			for (const name of [to, ...pieces]) expect([name, stood.has(name)]).toEqual([name, true]);
			if (!round) await town.walks(spot, HOME, 12, 1.7, world);
			await town.looks(HOME, { world });
			expect(state()).toEqual(before);
			left.push({ card: page.held(), page: await calm() });
		}
		const [first, , third] = left as [Weight, Weight, Weight];
		expect(Math.abs(third.card - first.card)).toBeLessThan(1000);
		expect(third.page - first.page).toBeLessThan(2.5e6);
		const { worst } = stream.keeper;
		console.log(
			`${to}: at most ${worst.card / 1e6} MB on the card, ${worst.page / 1e6} MB of arrays`
		);
		expect(worst.card).toBeLessThanOrEqual(POT.card);
		expect(worst.page).toBeLessThanOrEqual(POT.page);
		stream.dispose();
	}, 300_000);
