// All that grows around somebody with a phone, on a card of paper: what it weighs wherever one goes,
// that nothing is left of it when one has come home, and that a season is changed a little a frame.
import { afterAll, expect, setDefaultTimeout, spyOn, test } from 'bun:test';
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { GREEN } from '../bake/tiles/green';
import { readGreen } from '../bake/tiles/green/map';
import { airFor } from '../engine/air';
import { isPost } from '../engine/body';
import { atOnce } from '../engine/part';
import { WORDS } from '../engine/plants/living';
import { lighten } from '../engine/render/carry';
import { trunks } from '../engine/solid/street';
import { Stream } from '../engine/stream';
import { type Green, openGreen } from '../engine/stream/green';
import { Gardener, type NotesMeta } from '../engine/stream/green/gardener';
import { DAY, sunAt } from '../engine/sun';
import { newTouch } from '../engine/move/solids';
import { keepBook } from '../film/weight/card';
import { paperCanvas, paperPage } from '../film/weight/paper';
import type { Season } from '../film/types';
import { asset } from './read';

setDefaultTimeout(240_000);
const back = paperPage();
lighten(true, 'pocket');
afterAll(() => {
	lighten(false);
	back();
});
const canvas = paperCanvas(402, 714);
const book = keepBook(canvas.getContext('webgl2')!);
const renderer = new WebGLRenderer({ canvas });
const held = () => Object.values(book.held()).reduce((a, b) => a + b, 0);
const camera = new PerspectiveCamera(42, 402 / 714, 0.3, 9000);
const tiles = asset<NotesMeta>('green/plots').meta.tiles;
const files = Object.fromEntries(
	['trees', 'plots', ...tiles.map(({ id }) => id)].map((id) => [id, `file://${GREEN}${id}.bin`])
);
const map = readGreen();
const { height } = map;
let time = 0;

type City = { stream: Stream; green: Green; scene: Scene };
async function open(): Promise<City> {
	const stream = new Stream(renderer);
	const green = await openGreen({ renderer, height }, stream, files, { turn: atOnce });
	const scene = new Scene();
	scene.add(green.object);
	return { stream, green, scene };
}

/** One picture from somewhere. */
function look({ stream, green, scene }: City, [x, z, above = 1.7]: Place, season: Season) {
	const air = airFor(season, 'clear', 10, sunAt(DAY[season], 10));
	camera.position.set(x, height(x, z) + above, z);
	camera.updateMatrixWorld();
	time += 1 / 30;
	const sun = { dir: [0, 1, 0] } as never;
	const frame = { dt: 1 / 30, time, camera, look: camera.position, above, air, sun };
	stream.update({ ...frame, quality: 'low' });
	green.update({ ...frame, quality: 'low' });
	renderer.render(scene, camera);
}
type Place = readonly [x: number, z: number, above?: number];
/** Stays until all that belongs there is seen; says the most there was meanwhile. */
async function stands(city: City, at: Place, season: Season = 'summer'): Promise<number> {
	let most = 0;
	for (let k = 0; k < 2000; k++) {
		look(city, at, season);
		most = Math.max(most, held());
		await new Promise((done) => setTimeout(done));
		if (k > 3 && city.stream.settled && city.green.dressed) return most;
	}
	throw new Error('the green never came to rest');
}

const HOME: Place = [0, 40];
const PLACES: Record<string, Place> = {
	...{ 'English Garden': [1149, -1388], Leopoldstrasse: [560, -1700], Hofgarten: [430, -640] },
	...{ Theresienwiese: [-1950, 300], 'high up': [0, 40, 1500], 'the corner': [-2800, -2500] }
};

test('what grows holds its lid wherever one goes, and nothing of a place is left at home', async () => {
	const before = held();
	const city = await open();
	expect(held() - before).toBeLessThan(24e6);
	await stands(city, HOME);
	const first = held();
	const rounds: { bytes: number; pieces: number }[] = [];
	for (let round = 0; round < 3; round++) {
		for (const [name, at] of Object.entries(PLACES))
			expect([name, (await stands(city, at)) - before < 24e6]).toEqual([name, true]);
		await stands(city, HOME);
		rounds.push({ bytes: held(), pieces: book.pieces.size });
	}
	// Each species gets its room for two hundred living trees when the first of them is seen.
	expect(rounds[0]!.bytes - first).toBeLessThan(28 * 200 * WORDS * 4);
	expect(rounds[1]).toEqual(rounds[0]!);
	expect(rounds[2]).toEqual(rounds[0]!);
	city.stream.dispose();
	city.green.dispose();
	look({ ...city, scene: new Scene(), green: { update() {} } as never }, HOME, 'summer');
	// Three itself keeps a table of sixteen by sixteen dots for whatever shines.
	const left = [...book.pieces.values()].filter(({ bytes }) => bytes > 1024);
	expect(left.map(({ what, bytes }) => `${what} ${bytes}`)).toEqual([]);
});

test('a season turns model by model, and weighs nothing more', async () => {
	const city = await open();
	const grown = spyOn(Gardener.prototype, 'wear');
	await stands(city, PLACES['English Garden']!);
	const [weight, geometries] = [held(), renderer.info.memory.geometries];
	for (const season of ['autumn', 'winter', 'spring', 'summer'] as const) {
		await stands(city, PLACES['English Garden']!, season);
		expect(Math.abs(held() - weight)).toBeLessThan(50_000);
		expect(renderer.info.memory.geometries - geometries).toBeLessThan(4);
	}
	// All trees are grown anew for it, a second of work: once for each season and no more.
	expect(grown).toHaveBeenCalledTimes(4);
	grown.mockRestore();
	city.stream.dispose();
	city.green.dispose();
});

test('trunks stop whoever walks as in the whole city, and crowns whoever flies', async () => {
	const city = await open();
	const all = trunks({ baked: map.baked, height, list: map.outlines }).filter(isPost);
	const touch = newTouch();
	for (const name of ['Hofgarten', 'Leopoldstrasse', 'English Garden']) {
		const at = PLACES[name]!;
		await stands(city, at);
		const own = city.green.indoors;
		const near = all.filter(({ x, z }) => Math.hypot(x - at[0], z - at[1]) < 45);
		expect(near.length).toBeGreaterThan(10);
		for (const { x, y, z, r, tall } of near) {
			expect(own.solids()!.stands(x + 0.02, z, 0.3, y + 0.1, y + 1.8, touch)).toBeTrue();
			expect(Math.abs(touch.depth - (0.3 + r - 0.02))).toBeLessThan(0.012);
			expect(own.solids()!.holds(x, y + tall + 0.6, z, 0.3, touch)).toBeFalse();
			expect(own.aloft()!.holds(x + 0.4, y + tall * 3, z, 0.2, touch)).toBeTrue();
		}
	}
	city.stream.dispose();
	city.green.dispose();
});
