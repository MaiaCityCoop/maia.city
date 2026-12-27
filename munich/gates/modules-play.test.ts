// A game in the city as a visitor meets it: they come near, it wakes, the one key joins it, plays
// it and ends it; whoever goes away or a game that breaks leaves nothing behind.
import { afterAll, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PerspectiveCamera } from 'three';
import { airFor } from '../engine/air';
import { box } from '../engine/body';
import { Guests } from '../engine/guest';
import { newMover, stand, type Town } from '../engine/move/mover';
import { Space } from '../engine/move/space';
import { newWish, type Wish } from '../engine/move/wish';
import { REGISTER } from '../engine/solid/register';
import { DAY, sunAt } from '../engine/sun';
import type { Season, Weather } from '../film/types';
import type { Manifest } from '../modules/door/contract';
import { printOf } from '../modules/door/reader';
import { game } from '../modules/hostile/bench';
import { EXAMPLES, GAMES } from '../modules/list';
import { opens, Playing, stays } from '../modules/play';
import { found } from '../modules/play/found';
import { bodiesOf } from '../modules/play/place';
import { buildModules } from '../modules/ship';
import { files as page, modules } from '../page/files';
import { words } from '../ui/move/words';

const out = mkdtempSync(join(tmpdir(), 'munich-modules-'));
afterAll(() => rmSync(out, { recursive: true }));
const LONG = 60_000;
const DT = 1 / 60;
/** Milliseconds a worker gets for one answer. The pictures of this file pass some fifteen times faster
 * than on a screen, but a worker lives by the real clock: on a busy machine it would seem silent. */
const PATIENT = 5000;
const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));

/** Somebody with the city's own legs beside one game, and the pages that serve its files. */
async function meets(manifest: Manifest, script: string, from: [number, number]) {
	const { name } = manifest;
	await buildModules(out, { player: 'player.js', quickjs: 'quickjs.wasm', games: {} });
	writeFileSync(`${out}/${name}.js`, script);
	const at = (file: string) => `file://${out}/${file}`;
	const files = {
		...{ player: at('player.js'), quickjs: at('quickjs.wasm') },
		games: { [name]: at(`${name}.js`) },
		room: () => import('../modules/play/room')
	};
	const height = () => 0;
	const playing = new Playing({ height, files }, [manifest]);
	const space = new Space(height, [], undefined, bodiesOf([manifest], height));
	space.rooms.push(playing.indoors);
	const mover = newMover({ x: from[0], z: from[1], zoom: 0, yaw: 0, tilt: 0 });
	stand(mover, from[0], 0, from[1], 0);
	const town: Town = { space, air, rides: [], yards: [] };
	const guests = new Guests(mover, town, { playing });
	const camera = new PerspectiveCamera();
	let time = 0;
	let patience = PATIENT;
	const answers = async () => {
		for (const { link } of playing.rooms) {
			const late = () => link.state === 'opening' || link.done < link.next - 1;
			const owes = () => !link.over && !link.rests && late();
			if (!owes()) continue;
			while (owes() && patience > 0) {
				const from = performance.now();
				await Bun.sleep(1);
				patience -= performance.now() - from;
			}
			if (!owes()) patience = PATIENT;
		}
	};
	const step = async (wish: Partial<Wish> = {}) => {
		const cam = guests.step(Object.assign(newWish(), wish), DT, (time += DT));
		camera.position.set(cam.x, cam.y, cam.z);
		camera.updateMatrixWorld();
		playing.update({ dt: DT, camera, above: cam.y, air });
		await Bun.sleep(1);
		await answers();
	};
	const until = async (ready: () => boolean, most = 4000) => {
		for (let i = 0; i < most && !ready(); i++) await step();
		return ready();
	};
	const press = async () => {
		await step({ act: true });
		for (let i = 0; i < 12; i++) await step();
	};
	return { playing, guests, mover, camera, step, until, press, answers };
}

test(
	'the key joins a game, plays it and ends it, and nobody marks where it is',
	async () => {
		const { script, manifest } = game('bell');
		const it = await meets(manifest, script, [0, 1]);
		expect(it.playing.rooms).toEqual([]);
		expect(await it.until(() => it.mover.hint.line === 'Ring the bell')).toBe(true);
		const { hint } = it.mover;
		expect(words({ ...hint })).toContain('Ring the bell');
		expect(it.guests.game!.on).toBe(false);
		await it.press();
		expect(it.guests.game!.on).toBe(true);
		const [room] = it.playing.rooms;
		expect(await it.until(() => room!.offer === 'Ring the bell', 600)).toBe(true);
		for (let i = 1; i <= 9; i++) {
			await it.press();
			expect(await it.until(() => room!.board.score?.[0] === i, 600)).toBe(true);
		}
		expect(room!.board.text).toBe('Ring it ten times');
		expect(room!.near).toBe(true);
		await it.press();
		expect(await it.until(() => !it.guests.game!.on, 600)).toBe(true);
		expect(room!.board.score).toBeNull();
		// It still stands there for whoever comes next.
		expect(it.playing.rooms.length).toBe(1);
		it.playing.dispose();
		expect(it.playing.object.children).toEqual([]);
	},
	LONG
);

test(
	'whoever walks away ends the game, and far away nothing of it is left',
	async () => {
		const { script, manifest } = game('bell');
		const it = await meets(manifest, script, [0, 1]);
		await it.until(() => it.mover.hint.line === 'Ring the bell');
		await it.press();
		expect(it.guests.game!.on).toBe(true);
		for (let i = 0; i < 400 && it.guests.game!.on; i++) await it.step({ ahead: -1, fast: 1 });
		expect(it.guests.game!.on).toBe(false);
		const { x, z } = it.mover.walker;
		expect(Math.hypot(x, z)).toBeGreaterThan(2);
		// What is said at a game is not read out across the square.
		stand(it.mover, 40, 0, 0, 0);
		await it.step();
		await it.step();
		expect(it.playing.rooms.map(({ near }) => near)).toEqual([false]);
		stand(it.mover, 300, 0, 0, 0);
		await it.step();
		await it.step();
		expect(it.playing.rooms).toEqual([]);
		expect(it.playing.object.children).toEqual([]);
		expect(it.playing.broken.size).toBe(0);
	},
	LONG
);

test(
	'a game that breaks down lets its player go and never comes back',
	async () => {
		const bad = `play({ start() { city.thing(city.shape('a', [{ kind: 'ball', size: [1, 1, 1] }])) },
			step(players) { if (players[0]?.plays) while (true); } });`;
		const print = await printOf(new TextEncoder().encode(bad) as Uint8Array<ArrayBuffer>);
		const it = await meets({ ...game('bell').manifest, print }, bad, [0, 1]);
		await it.until(() => it.mover.hint.line === 'Ring the bell');
		await it.press();
		expect(await it.until(() => it.playing.broken.size > 0, 1500)).toBe(true);
		for (let i = 0; i < 90; i++) await it.step();
		expect([...it.playing.broken.values()][0]).toMatch(/interrupted|answer/);
		expect(it.guests.game!.on).toBe(false);
		expect(it.mover.hint.line).toBe('');
		expect(it.playing.rooms).toEqual([]);
		expect(it.playing.object.children).toEqual([]);
		// And whoever is still there walks on as ever.
		const { z } = it.mover.walker;
		for (let i = 0; i < 60; i++) await it.step({ ahead: -1 });
		expect(it.mover.walker.z).toBeGreaterThan(z + 0.5);
	},
	LONG
);

test(
	'a file that is not the one on the list does not start',
	async () => {
		const { script, manifest } = game('bell');
		const it = await meets(manifest, `${script}\n`, [0, 1]);
		expect(await it.until(() => it.playing.broken.size > 0, 1500)).toBe(true);
		expect([...it.playing.broken.values()][0]).toMatch(/fingerprint|print|list/);
	},
	LONG
);

test(
	'what only grows runs once: its worker ends, its things stay, and no key belongs to it',
	async () => {
		const tree = `play({ start() { city.shape('stem', [{ kind: 'cylinder', size: [0.3, 2.4, 0.3],
			at: [0, 1.2, 0], material: 'bark' }]); city.thing('stem', { yaw: city.chance() }); } });`;
		const print = await printOf(new TextEncoder().encode(tree) as Uint8Array<ArrayBuffer>);
		const { join: _, ...plain } = game('bell').manifest;
		const it = await meets({ ...plain, kind: 'grow', print, stands: [] }, tree, [0, 1]);
		expect(await it.until(() => !!it.playing.rooms[0]?.things?.count, 1500)).toBe(true);
		const [room] = it.playing.rooms;
		expect(room!.link.rests).toBe(true);
		for (let i = 0; i < 200; i++) await it.step();
		expect(it.playing.rooms).toEqual([room!]);
		expect(room!.things!.count).toBe(1);
		expect(room!.link.next).toBe(0);
		expect(it.mover.hint.line).toBe('');
		expect([...room!.link.told]).toEqual([]);
	},
	LONG
);

test('a city that closes while a game is on its way starts no worker for it', async () => {
	const { script, manifest } = game('bell');
	const it = await meets(manifest, script, [0, 1]);
	await it.step();
	it.playing.dispose();
	for (let i = 0; i < 60; i++) await Bun.sleep(5);
	expect(it.playing.rooms).toEqual([]);
	expect(it.playing.object.children).toEqual([]);
	expect(it.playing.broken.size).toBe(0);
});

test(
	'whoever plays to the end keeps one thing on this device, and only once',
	async () => {
		const gift = `play({ start() { city.thing(city.shape('a', [{ kind: 'ball', size: [1, 1, 1] }])) },
			step([one]) { if (!one?.plays) return; one.gift(); one.gift(); one.out(); } });`;
		const print = await printOf(new TextEncoder().encode(gift) as Uint8Array<ArrayBuffer>);
		const plain = game('bell').manifest;
		const it = await meets({ ...plain, name: 'giving', print, gift: 'A small bell' }, gift, [0, 1]);
		await it.until(() => it.mover.hint.line === 'Ring the bell');
		await it.press();
		expect(await it.until(() => found().length > 0, 600)).toBe(true);
		expect(found()).toEqual([{ name: 'giving', gift: 'A small bell' }]);
		expect([...it.playing.rooms[0]!.link.told]).toEqual([]);
		it.playing.dispose();
	},
	LONG
);

test(
	'feet that a game keeps can be turned by it, and the gaze turns with them',
	async () => {
		const turning = `play({ start() { city.thing(city.shape('a', [{ kind: 'ball', size: [1, 1, 1] }])) },
			step([one]) { if (one?.joined) this.at = city.time; if (!one?.plays) return;
			one.offer('Go on'); one.bind(0, 1, city.time > this.at + 1 ? 2 : 0.5); } });`;
		const print = await printOf(new TextEncoder().encode(turning) as Uint8Array<ArrayBuffer>);
		const it = await meets({ ...game('bell').manifest, print }, turning, [0, 1]);
		await it.until(() => it.mover.hint.line === 'Ring the bell');
		await it.press();
		// The game answers from a worker, which a busy machine may keep waiting for a while.
		const looks = (yaw: number) => it.until(() => Math.abs(it.mover.cam.yaw - yaw) < 0.05);
		expect(await it.until(() => !!it.playing.rooms[0]!.bound)).toBe(true);
		expect(await looks(0.5)).toBe(true);
		// They look a little to the right; that stays theirs when the feet turn.
		await it.step({ turn: 0.3 });
		expect(await looks(2.3)).toBe(true);
		for (let i = 0; i < 45; i++) await it.step();
		expect(it.mover.cam.yaw).toBeCloseTo(2.3, 1);
		it.playing.dispose();
	},
	LONG
);

test(
	'a key with nothing to do does nothing: it throws nobody out of their game',
	async () => {
		const quiet = `let n = 0; play({ start() {}, step([one]) { if (!one) return;
			if (!one.plays) { one.offer('Play a game'); return; }
			if (one.joined) n = city.time;
			const busy = city.time < n + 1; one.offer(busy ? '' : 'Play a game');
			if (one.key) city.score(7, 0); } });`;
		const print = await printOf(new TextEncoder().encode(quiet) as Uint8Array<ArrayBuffer>);
		const { join: _, ...plain } = game('bell').manifest;
		const it = await meets({ ...plain, print }, quiet, [0, 1]);
		expect(await it.until(() => it.mover.hint.line === 'Play a game')).toBe(true);
		await it.press();
		const [room] = it.playing.rooms;
		// The press has been taken: nothing is offered while the pieces are set up, and no way out.
		expect([it.guests.game!.on, words({ ...it.mover.hint })]).toEqual([true, '']);
		expect(it.mover.hint.kind as string).toBe('game');
		for (let i = 0; i < 3; i++) await it.press();
		expect([it.guests.game!.on, room!.board.score]).toEqual([true, null]);
		// The same words as before are said again once they are true again.
		expect(await it.until(() => it.mover.hint.line === 'Play a game', 600)).toBe(true);
		await it.press();
		expect(await it.until(() => room!.board.score?.[0] === 7, 600)).toBe(true);
		room!.leave();
		await it.step();
		expect(it.guests.game!.on).toBe(false);
		it.playing.dispose();
	},
	LONG
);

test('when rain begins whoever plays is told why everybody goes, and has time to read it', async () => {
	const { script, manifest } = game('bell');
	const it = await meets({ ...manifest, dry: true }, script, [0, 1]);
	await it.until(() => it.mover.hint.line === 'Ring the bell');
	await it.press();
	const [room] = it.playing.rooms;
	const rain = airFor('summer', 'rain', 12, sunAt(DAY.summer, 12));
	const { camera } = it;
	const after = async (seconds: number) => {
		for (let t = 0; t < seconds; t += DT) {
			it.playing.update({ dt: DT, camera, above: 2, air: rain });
			await it.answers();
		}
		return it.playing.rooms.length;
	};
	expect(await after(1)).toBe(1);
	expect(room!.board.text).toMatch(/rain/);
	expect(await after(3)).toBe(1);
	expect(room!.board.text).toMatch(/rain/);
	expect(await after(2)).toBe(0);
	// Whoever only looks on sees them gone; nothing is said to them.
	it.playing.dispose();
});

test('a game that wants it dry is not there in rain and snow', () => {
	const own = { ...game('bell').manifest, open: [9, 21] as const };
	const at = (weather: Weather, season: Season = 'summer', hour = 12) =>
		airFor(season, weather, hour, sunAt(DAY[season], hour));
	expect(opens({ ...own, dry: true }, at('clear'))).toBe(true);
	expect(opens({ ...own, dry: true }, at('rain'))).toBe(false);
	expect(opens({ ...own, dry: true }, at('snow', 'winter'))).toBe(false);
	expect(opens({ ...own, dry: true }, at('clear', 'winter'))).toBe(false);
	expect(opens(own, at('rain'))).toBe(true);
	expect(opens(own, at('clear', 'summer', 22))).toBe(false);
	// Whoever plays may finish after its hours, but nobody plays on in the rain.
	const dry = { ...own, dry: true };
	expect(stays(dry, at('clear', 'summer', 22), true)).toBe(true);
	expect(stays(dry, at('clear', 'summer', 22), false)).toBe(false);
	expect(stays(dry, at('rain'), true)).toBe(false);
});

test('a module is told how high the city itself stands around it', () => {
	const wall = box('wall', [3, 0, 0], [0.5, 2, 2.2], 0);
	const space = new Space(() => 0, [], undefined, [wall]);
	expect(space.tall(3, 0, 0)).toBe(2.5);
	expect(space.tall(3, 0, 1.5)).toBe(2.5);
	expect(space.tall(4.2, 0, 0)).toBe(0);
	expect(space.tall(3, 2.4, 0)).toBe(0);
});

test('the page brings the files of every game, and the city knows what stands there', async () => {
	await buildModules(out, modules);
	for (const file of [modules.player, modules.quickjs, ...Object.values(modules.games)])
		expect([file, existsSync(join(out, file))]).toEqual([file, true]);
	expect(Object.keys(modules.games).sort()).toEqual(GAMES.map(({ name }) => name).sort());
	expect(Object.values(page)).not.toContain(modules.player);
	// The app's own bundler has a line for each of them too: munich/modules/files.ts.
	const lines = await Bun.file(`${import.meta.dir}/../modules/files.ts`).text();
	for (const { name } of GAMES) expect(lines).toContain(`../games/${name}/game.`);
	for (const { name } of EXAMPLES) expect(Object.keys(modules.games)).not.toContain(name);
	expect(REGISTER.games).toBeDefined();
});
