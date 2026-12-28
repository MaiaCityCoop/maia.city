// The games in a city that streams: the city knows from the beginning who plays where, a game wakes
// when somebody comes near it, plays, and all of it goes when they have left. A game that is still
// on its way then never starts.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GAMES } from '../modules/list';
import { buildModules } from '../modules/ship';
import type { Addresses } from '../modules/play';
import { SITES } from '../engine/stream/budget';
import { modules } from '../page/files';
import {
	arrays,
	AWAY,
	calm,
	listed,
	NOON,
	openPage,
	type Page,
	type Spot,
	Town
} from './stream-town';

const out = mkdtempSync(join(tmpdir(), 'munich-stream-games-'));
let page: Page;
let files: Addresses;
beforeAll(async () => {
	// The page of paper has no workers, and a game is nothing without one.
	const { Worker } = globalThis;
	page = await openPage();
	globalThis.Worker = Worker;
	files = await addresses();
}, 60_000);
afterAll(() => {
	page.close();
	rmSync(out, { recursive: true });
});

async function addresses(): Promise<Addresses> {
	await buildModules(out, modules);
	const at = (file: string) => `file://${out}/${file}`;
	const games = Object.entries(modules.games).map(([name, file]) => [name, at(file)]);
	return {
		...{ player: at(modules.player), quickjs: at(modules.quickjs) },
		games: Object.fromEntries(games),
		room: () => import('../modules/play/room')
	};
}

/** Ten pictures in the time they take on a page. A game works beside it and is held to the city's clock:
 * pictures that rush by would call it silent before it could answer. */
async function passes(town: Town, spot: Spot): Promise<void> {
	const till = performance.now() + 10_000 / 30;
	await town.looks(spot, { world: NOON, only: 10 });
	await Bun.sleep(Math.max(till - performance.now(), 0));
}

test('each game wakes when one comes, weighs no more than it said, and goes three times', async () => {
	const town = new Town(page, [listed('games')], { afar: files });
	const { playing } = town.afar!;
	await town.looks(AWAY);
	expect(playing.rooms).toEqual([]);
	const before = { card: page.held(), page: await calm() };
	for (let round = 0; round < 3; round++) {
		for (const { name, place } of GAMES) {
			const spot = [place.at[0] + 9, place.at[1] + 7] as Spot;
			for (let k = 0; k < 200 && !playing.rooms.some((it) => it.things); k++)
				await passes(town, spot);
			for (let k = 0; k < 9; k++) await passes(town, spot);
			expect(playing.rooms.map(({ manifest }) => manifest.name)).toEqual([name]);
			const [card, own] = [page.held() - before.card, arrays() - before.page];
			console.log(
				`${name}: ${(card / 1e6).toFixed(1)} MB on the card, ${(own / 1e6).toFixed(1)} MB of arrays`
			);
			expect(card).toBeLessThanOrEqual(SITES.games.card);
			expect(own).toBeLessThanOrEqual(SITES.games.page);
			await town.looks(AWAY);
			expect(playing.rooms).toEqual([]);
		}
		expect(page.held() - before.card).toBeLessThan(0.3e6);
	}
	expect((await calm()) - before.page).toBeLessThan(2.5e6);
	town.stream.dispose();
}, 200_000);

test('whoever leaves while a game is on its way never meets it', async () => {
	const town = new Town(page, [listed('games')], { afar: files });
	const { playing } = town.afar!;
	const [x, z] = GAMES[0]!.place.at;
	await town.looks([x + 9, z + 7], { only: 3 });
	await town.looks(AWAY);
	await Bun.sleep(300);
	expect(playing.rooms).toEqual([]);
	town.stream.dispose();
}, 60_000);
