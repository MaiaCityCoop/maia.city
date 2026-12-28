// The southern walk is built over three kilometres at once, so somebody who comes near it fetches the
// river and the ground beside it in one go. It is no more of the map than the walk asks about, and
// where the net is gone nobody asks for it again and again.
import { expect, test } from 'bun:test';
import { gzipSync } from 'node:zlib';
import { PerspectiveCamera, Scene } from 'three';
import type { Box } from '../city/geo';
import { type Arrays, pack } from '../city/pack';
import { airFor } from '../engine/air';
import { southWalk } from '../engine/isar';
import { COURSE, placeAt, STEP } from '../engine/isar/course';
import { ASIDE, Floor } from '../engine/isar/floor';
import { shoreIs, shoreNow } from '../engine/isar/shore';
import { atOnce, type Frame } from '../engine/part';
import type { Kit } from '../engine/parts';
import { asMap } from '../engine/stream/ground/again';
import { QUARTER } from '../engine/stream/ground/data';
import { openRivers } from '../engine/stream/water';
import { alongOf, type Opened } from '../engine/stream/water/pour';
import { Walk } from '../engine/stream/water/walk';
import { DAY, sunAt } from '../engine/sun';
import { far, files, tile, whole } from './stream-ground/map';
import { eyeAt, Paper } from './stream-ground/paper';
import { said } from './stream-water/map';

/** On the lawn beside the river, a kilometre from its end. */
const EYE = eyeAt(100, 1111, 1.7);
const none = async () => alongOf([], () => false);
/** Until whatever was promised is kept. */
const settled = () => new Promise((done) => setTimeout(done, 0));

/** The tiles of ground the walk fetches when somebody comes. */
async function fetched(): Promise<string[]> {
	let ids: string[] = [];
	const map = async (near: (box: Box) => boolean): Promise<Arrays> => {
		ids = far()
			.tiles.filter(({ box }) => near(box))
			.map(({ id }) => id);
		return {};
	};
	const walk = new Walk(said(), whole().height, { along: none }, map);
	walk.update(EYE, 0);
	await settled();
	walk.dispose();
	return ids;
}

test('of the ground it fetches what lies beside the river, and finds there what the map says', async () => {
	const ids = await fetched();
	const packed = ids.reduce((sum, id) => {
		const { arrays, meta } = files().get(id)!;
		return sum + gzipSync(pack(arrays, meta)).length;
	}, 0);
	console.log('ground for the walk', ids.length, 'files', (packed / 1e6).toFixed(2), 'MB');
	expect(ids.length).toBeGreaterThan(10);
	expect(packed).toBeLessThan(1.6e6);
	const { height, baked } = whole();
	const own = asMap(ids.map((id) => ({ tile: tile(id), fine: id.length === QUARTER })));
	const [some, all] = [own, baked.ground.arrays].map((map) => new Floor(map, height)) as [
		Floor,
		Floor
	];
	let [seen, off] = [0, 0];
	for (let i = 0; i < COURSE.length; i += 2)
		for (let v = -ASIDE; v <= ASIDE; v += 3.1) {
			const [x, z] = placeAt(i * STEP, v);
			const [a, b] = [some.kind(x, z), all.kind(x, z)];
			if (b) seen++;
			if (a !== b || Math.abs(some.at(x, z) - all.at(x, z)) > 1e-9) off++;
		}
	expect([seen > 100_000, off]).toEqual([true, 0]);
}, 120_000);

/** A river without water: only when it is asked for counts here. */
const dry: Opened = {
	frame: { tiles: 0, minX: 0, minZ: 0, wide: 1, high: 1 },
	tiles: [],
	rings: { ringSizes: new Uint16Array(0), ringPoints: new Int32Array(0) },
	rims: { right: new Float32Array(1), left: new Float32Array(1) },
	early: { places: new Int32Array(0), told: new Int16Array(0) }
};

test('without a net it asks now and then, not at every frame, and is there when the net is back', async () => {
	let [asked, net] = [0, false];
	const along = async () => {
		asked++;
		if (!net) throw new Error('no net');
		return none();
	};
	const walk = new Walk(dry, () => 0, { along });
	const seconds = async (from: number, to: number) => {
		for (let now = from * 1000; now < to * 1000; now += 16) {
			walk.update(EYE, now);
			await settled();
		}
	};
	shoreIs(undefined);
	await seconds(0, 20);
	expect(asked).toBeGreaterThan(1);
	expect(asked).toBeLessThan(12);
	expect(shoreNow()).toBeUndefined();
	net = true;
	await seconds(20, 31);
	expect(shoreNow()).toBeDefined();
	walk.dispose();
	expect(shoreNow()).toBeUndefined();
}, 120_000);

test('nobody fetches it for a city in which the walk is not built', async () => {
	const camera = new PerspectiveCamera();
	const air = airFor('summer', 'clear', 10, sunAt(DAY.summer, 10));
	const frame = { dt: 1, time: 1, camera, look: camera.position, above: 1.7, air, quality: 'low' };
	const asks = async (south: boolean) => {
		let asked = 0;
		const along = () => {
			asked++;
			return none();
		};
		const water = { open: async () => dry, along };
		const stream = { helper: { ask: { water } }, eye: EYE, add() {} };
		const site = {
			renderer: new Paper(),
			scene: new Scene(),
			height: () => 0,
			pass: () => () => {}
		};
		const all = { ...site, turn: atOnce, wave: false, south };
		const rivers = await openRivers(all as never, stream as never, {});
		rivers.update!(frame as never);
		await settled();
		rivers.dispose!();
		return asked;
	};
	expect(await asks(true)).toBe(1);
	expect(await asks(false)).toBe(0);
});

test('whoever opens the page beside the river gets the city with the river told to its walk', async () => {
	const opened = async (x: number, along: () => Promise<Awaited<ReturnType<typeof none>>>) => {
		const water = { open: async () => dry, along };
		const stream = { helper: { ask: { water } }, add() {} };
		const site = {
			renderer: new Paper(),
			scene: new Scene(),
			height: () => 0,
			pass: () => () => {}
		};
		const all = { ...site, turn: atOnce, wave: false, south: true };
		const rivers = await openRivers(all as never, stream as never, {});
		await rivers.begin({ x, z: EYE.z });
		const there = !!shoreNow();
		rivers.dispose!();
		return there;
	};
	shoreIs(undefined);
	const slow = () => new Promise<void>((done) => setTimeout(done, 30)).then(none);
	expect(await opened(EYE.x, slow)).toBe(true);
	expect(await opened(4000, slow)).toBe(false);
	// Without a net the city opens all the same, and the walk comes later.
	const gone = () => Promise.reject(new Error('no net'));
	expect(await opened(EYE.x, gone)).toBe(false);
});

test('the ground goes as soon as the walk is laid on it, and nobody gets a second river', async () => {
	let asked = 0;
	const along = () => {
		asked++;
		return none();
	};
	const walk = new Walk(
		dry,
		() => 0,
		{ along },
		async () => asMap([])
	);
	let now = 0;
	const goes = async (x: number) => {
		walk.update({ ...EYE, x }, (now += 5000));
		await settled();
		Bun.gc(true);
	};
	const part = southWalk({ baked: { ground: { arrays: {} } }, height: () => 0 } as unknown as Kit);
	const camera = new PerspectiveCamera();
	camera.position.set(EYE.x, EYE.above, EYE.z);
	await goes(EYE.x);
	expect(shoreNow()!.ground).toBeDefined();
	part.update!({ dt: 1, camera, above: EYE.above } as Frame);
	expect(shoreNow()!.ground).toBeUndefined();
	// To the other end of the city and back: the walk still stands, and asks the river it was given.
	for (const x of [4000, EYE.x, 4000, EYE.x]) await goes(x);
	expect([asked, !!shoreNow()]).toEqual([1, true]);
	// Whoever builds it anew needs all of it anew.
	part.dispose!();
	for (const x of [4000, EYE.x]) await goes(x);
	expect([asked, !!shoreNow()?.ground]).toEqual([2, true]);
	walk.dispose();
});
