// A place comes when somebody is near and goes when they have left, through the same door and under
// the same lid as the houses: three times in a row, with nothing left behind on the card, in the scene, in
// the way of whoever walks or in the picture. And none of them ever weighs more than it said. The
// large ones, at which there is more to do, have gates of their own.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { PARTS } from '../engine/parts';
import { coming, HOUSES, PIECED, PIECES, POT, SITES, type SiteName } from '../engine/stream/budget';
import { type Eye, NOTHING, plus, type Weight } from '../engine/stream/contract';
import { Mason } from '../engine/stream/houses/mason';
import { HousePart } from '../engine/stream/houses/part';
import { Site } from '../engine/stream/sites';
import { type Wish, wishesOf } from '../engine/stream/wishes';
import { onDisk } from '../film/weight/count';
import { AWAY, EVENING, listed, NOON, openPage, type Page, spotOf, Town } from './stream-town';
import { visits } from './stream-visits';

/** Who has a gate of their own: stream-<this>.test.ts. */
const OWN: Partial<Record<SiteName, string>> = {
	'viaduct at Candidplatz': 'viaduct',
	'S-Bahn at Ostbahnhof': 'east',
	Hackerbrücke: 'hacker',
	games: 'games',
	'Stadium on Grünwalder Straße': 'stadium',
	Theresienwiese: 'fair'
};
/** What a first visit adds for good: the table of all bodies and clothes grows by the few things that
 * only the guests of the English Garden have, and the page keeps how they are moulded and how they
 * sit. No second visit adds anything. */
const GARDEN = 'beer garden and temple hill';
const LEAVES: Partial<Record<SiteName, Weight>> = { [GARDEN]: { card: 1e6, page: 7.5e6 } };

let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

for (const name of Object.keys(SITES) as SiteName[])
	if (!OWN[name])
		test(`${name}: comes, is no heavier than it said, and goes without a trace, three times`, async () => {
			const looks = [NOON, EVENING].map((world) => ({ world, seconds: 3 }));
			await visits(page, name, { looks, leaves: LEAVES[name] });
		}, 120_000);

test('every other place has a gate of its own', () => {
	for (const file of Object.values(OWN))
		expect([file, existsSync(`${import.meta.dir}/stream-${file}.test.ts`)]).toEqual([file, true]);
});

test('whoever turns round while a place is being built leaves nothing of it there', async () => {
	const town = new Town(page, [listed(GARDEN)]);
	await town.looks(AWAY);
	const before = page.held();
	const { keeper } = town.stream;
	const came: number[] = [];
	for (const only of [1, 4, 8, 12, 20, 40]) {
		await town.looks(spotOf(listed(GARDEN)), { only });
		came.push(town.scene.children.length);
		await town.looks(AWAY);
		expect([only, town.scene.children.length, keeper.taken.card]).toEqual([only, 0, 0]);
	}
	// It was not there yet when one left, or this would say nothing.
	expect(came[0]).toBe(0);
	expect(page.held() - before).toBeLessThan(LEAVES[GARDEN]!.card);
	town.stream.dispose();
}, 120_000);

test('what comes and goes is what has a line in the table, and only in a small city', () => {
	const list = PARTS.filter((it) => it.name in SITES);
	expect(list.map(({ name }) => name).sort()).toEqual(Object.keys(SITES).sort() as never);
	const all = [...Object.keys(SITES), ...PIECED].sort();
	expect([...coming({ rung: 'pocket', tiles: {} })].sort()).toEqual(all as never);
	// The smallest city has the same places under a smaller lid (stream-early-ladder.test.ts). Computers
	// have none that comes and goes.
	expect(coming({ rung: 'bare', tiles: {} })).toEqual(coming({ rung: 'pocket', tiles: {} }));
	for (const files of [{ tiles: {} }, { rung: 'pocket' }] as const)
		expect(coming(files).size).toBe(0);
	expect(HOUSES.card).toBeLessThanOrEqual(POT.card);
});

test('at every place all of it fits under the lid, with its neighbours and the houses around', async () => {
	const files = onDisk().tiles!.houses;
	const none = {} as never;
	const houses = new HousePart(await new Mason().open(files), none, none);
	const list = PARTS.filter((it) => it.name in SITES);
	const sites = list.map((it) => new Site(it, none, { frame: () => undefined } as never));
	const sum = (all: readonly Wish[]) => all.reduce((a, { weight }) => plus(a, weight), NOTHING);
	for (const it of list) {
		// One tent at a time, and what stands only on some days, as on one of those.
		const own = (it.pieces ?? []).filter(({ when }) => when).map(({ name }) => PIECES[name]);
		for (const [x, z] of it.along ?? [it.at!])
			for (const ahead of [-1, 1]) {
				const eye: Eye = { x, z, above: 1.7, speed: [0, 0], ahead: [0, ahead] };
				const near = sum(wishesOf([houses], eye).filter(({ note }) => !note.instead));
				const card = Math.min(near.card + houses.around.most, HOUSES.card);
				const all = [{ card, page: near.page }, ...own].reduce(
					(so, one) => plus(so, one),
					sum(wishesOf(sites, eye))
				);
				expect([it.name, all.card <= POT.card, all.page <= POT.page, all]).toEqual([
					...[it.name, true, true],
					all
				]);
			}
	}
}, 60_000);
