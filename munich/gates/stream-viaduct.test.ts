// The viaduct at Candidplatz and the rails around the stadium come by themselves when one goes to
// Giesing, stand in the way while they are there, and leave nothing when one has gone.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { APART, at, COLUMNS } from '../engine/giesing/plan';
import { groundUnder, railsOn } from '../engine/giesing/rails';
import { tramsOf } from '../engine/riverside';
import { asset } from './read';
import { AWAY, EVENING, listed, NOON, openPage, type Page, spotOf, Town } from './stream-town';
import { visits } from './stream-visits';

const NAME = 'viaduct at Candidplatz';
let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

test('it comes, is no heavier than it said, and goes without a trace, three times', async () => {
	await visits(page, NAME, { looks: [{ world: NOON }, { world: EVENING }] });
}, 120_000);

test('its columns stand in the way only while they are there', async () => {
	const town = new Town(page, [listed(NAME)]);
	const [x, z] = at(COLUMNS[3]!, APART);
	const free = () => town.space.free(x, page.kit.height(x, z), z, 0.3, 1.7);
	await town.looks(AWAY);
	expect(free()).toBe(true);
	await town.looks(spotOf(listed(NAME)));
	expect(free()).toBe(false);
	await town.looks(AWAY);
	expect(free()).toBe(true);
	town.stream.dispose();
}, 60_000);

test('the rails lie on the little ground a phone keeps for them as they do on all of it', () => {
	const [ground, tracks] = [asset('ground').arrays, tramsOf(asset('streets'))];
	const own = groundUnder(tracks, ground);
	const bytes = Object.values(own).reduce((sum, { byteLength }) => sum + byteLength, 0);
	console.log(`the ground under the rails: ${bytes} bytes`);
	expect(bytes).toBeLessThan(400_000);
	const land = page.kit.height;
	const [few, all] = [railsOn(tracks, own, land), railsOn(tracks, ground, land)];
	expect(few.attributes.position!.array).toEqual(all.attributes.position!.array);
});
