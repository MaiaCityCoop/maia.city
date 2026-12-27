// The real houses of a phone on a card of paper: what they weigh wherever one goes, that all near
// ones are as fine as in the whole city, and that nothing is left of a place one has come home from.
import { afterAll, expect, test } from 'bun:test';
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { awayFrom, boxOf, tilesIn } from '../city/tile';
import { airFor } from '../engine/air';
import { MIDDLE } from '../engine/places/site';
import { keyOf } from '../engine/stream/contract';
import { Houses, openHouses } from '../engine/stream/houses';
import { Stream } from '../engine/stream';
import { Mason } from '../engine/stream/houses/mason';
import { LIMITS } from '../engine/stream/keeper';
import { LAKE, TAKES } from '../engine/pocket';
import { lighten } from '../engine/render/carry';
import type { PartName } from '../engine/solid/register';
import { DAY, sunAt } from '../engine/sun';
import { keepBook } from '../film/weight/card';
import { onDisk } from '../film/weight/count';
import { paperCanvas, paperPage } from '../film/weight/paper';

const back = paperPage();
// The pictures of a phone: a computer's are 17 MB more, for all houses together.
lighten(true, 'pocket');
afterAll(() => {
	lighten(false);
	back();
});
const canvas = paperCanvas(402, 714);
const book = keepBook(canvas.getContext('webgl2')!);
const renderer = new WebGLRenderer({ canvas });
const scene = new Scene();
const camera = new PerspectiveCamera(42, 402 / 714, 0.3, 9000);
const held = () => Object.values(book.held()).reduce((a, b) => a + b, 0);
const air = airFor('summer', 'clear', 10, sunAt(DAY.summer, 10));
let time = 0;
type City = { stream: Stream; houses: Houses };
/** Every part stands that has a house of its own in the place of a plain one. */
const ALL = [...Object.keys(TAKES), LAKE.name] as PartName[];

/** Stands somewhere until all that belongs there is seen. */
async function stands({ stream, houses }: City, x: number, z: number, above = 1.7) {
	camera.position.set(x, above, z);
	camera.updateMatrixWorld();
	let most = 0;
	for (let k = 0; k < 2000; k++) {
		time += 1;
		const plain = {
			dt: 1,
			time,
			camera,
			look: camera.position,
			above,
			air,
			quality: 'low'
		} as const;
		const frame = { ...plain, sun: { dir: [0, 1, 0] } as never };
		stream.update(frame);
		houses.update(frame);
		renderer.render(scene, camera);
		most = Math.max(most, held());
		await new Promise((done) => setTimeout(done));
		if (k > 3 && stream.settled) return most;
	}
	throw new Error('the houses never came to rest');
}

test('a phone holds the houses of all Munich, and the near ones as fine as ever', async () => {
	const stream = new Stream(renderer);
	const houses = await openHouses({ renderer }, stream, onDisk().tiles!, ALL);
	const city = { stream, houses };
	for (const _ of houses.settle());
	scene.add(houses.object);
	const { part } = houses;
	const { keeper } = stream;
	// Every tile stands there from the first picture on, those too that something stands in for now.
	const far = new Map(houses.object.children.map((it) => [it.name, it]));
	expect(part.tiles.filter(({ id }) => !far.has(`far ${id}`))).toEqual([]);
	const first = held();
	expect(first).toBeLessThan(15e6);
	const places = [
		[0, 40],
		[600, -1200],
		[-1500, 700]
	] as const;
	const weights: number[] = [];
	for (const [x, z] of places) {
		const most = await stands(city, x, z);
		weights.push(held());
		// The skins' picture and what is painted for all houses alike come with the first of them.
		expect(most).toBeLessThan(first + 14e6 + LIMITS.card);
		expect(keeper.worst.card).toBeLessThanOrEqual(LIMITS.card);
		for (const { id, box, bytes, instead } of part.tiles) {
			const away = awayFrom(box, x, z);
			const seen = (kind: string) => keeper.shows(keyOf(id, `houses ${kind}`));
			if (instead) {
				expect([seen('body'), far.get(`far ${id}`)!.visible]).toEqual([false, false]);
				continue;
			}
			if (away < 300) expect(seen('body')).toBe(true);
			if (away < 300 && bytes.trim) expect(seen('trim')).toBe(true);
			// Where the near houses are seen the far ones are not, and the other way round.
			expect(far.get(`far ${id}`)!.visible).toBe(!seen('body'));
		}
		expect(houses.indoors.here(x, z)).toBe(true);
	}
	await stands(city, 0, 40);
	expect(held()).toBe(weights[0]!);
	stream.dispose();
	houses.dispose();
	// One dot to send into, and three's own.
	expect(held()).toBeLessThan(1e6);
}, 400_000);

/** The far houses' lists, each held so loosely that it goes once nobody else needs it. */
async function opened(): Promise<{ houses: Houses; lists: WeakRef<object>[] }> {
	const mason = new Mason();
	const far = await mason.open(onDisk().tiles!.houses);
	const lists = far.sheets.flatMap((s) => (s ? [new WeakRef(s.rows[0]!.array)] : []));
	return { houses: new Houses({ renderer }, new Stream(renderer), far), lists };
}

test('what lies on the card is not kept on the page as well', async () => {
	const { houses, lists } = await opened();
	for (const _ of houses.settle());
	for (let k = 0; k < 4; k++) {
		await new Promise((done) => setTimeout(done, 20));
		Bun.gc(true);
	}
	const kept = lists.filter((it) => it.deref()).length;
	houses.dispose();
	// The last one may still lie on the stack; with one careless closure it is all of them, 7 MB.
	expect(lists.length).toBeGreaterThan(150);
	expect(kept).toBeLessThan(5);
}, 60_000);

test('where houses stand near there are far ones', async () => {
	const mason = new Mason();
	const { tiles, sheets } = await mason.open(onDisk().tiles!.houses);
	// Every seventh, and those that give way to something: all of them take a minute.
	for (const [k, { id, instead }] of tiles.entries()) {
		if (k % 7 && !instead) continue;
		const near = await mason.build(id, 'body');
		for (const { skins } of near) if (skins) mason.free(skins.first, skins.many);
		expect([id, !!sheets[k]]).toEqual([id, near.some(({ index }) => index.length > 0)]);
	}
}, 200_000);

test('the plain houses give way in the frame in which a place comes, and are back in the one in which it goes', async () => {
	const stream = new Stream(renderer);
	const houses = await openHouses({ renderer }, stream, onDisk().tiles!, ['landmarks']);
	const name = 'beer garden and temple hill';
	const theirs = houses.part.tiles.filter(({ instead }) => instead === name);
	expect(theirs.length).toBeGreaterThan(0);
	const [x, z] = MIDDLE;
	const seen = () => {
		const far = houses.object.children.filter(({ visible }) => visible).map((it) => it.name);
		return theirs.map(({ id }) => [
			far.includes(`far ${id}`),
			stream.keeper.shows(keyOf(id, 'houses body'))
		]);
	};
	const each = (it: boolean[]) => theirs.map(() => it);
	expect(seen()).toEqual(each([true, false]));
	await stands({ stream, houses }, x, z);
	expect(seen()).toEqual(each([false, true]));
	for (let k = 0; k < 2; k++) {
		houses.replace(name, true);
		// Neither is seen, though the near ones still lie on the card until the next frame.
		expect(houses.object.children.filter(({ visible }) => visible).length).toBeGreaterThan(9);
		await stands({ stream, houses }, x, z);
		expect(seen()).toEqual(each([false, false]));
		houses.replace(name, false);
		expect(seen()).toEqual(each([true, false]));
		await stands({ stream, houses }, x, z);
		expect(seen()).toEqual(each([false, true]));
	}
	stream.dispose();
	houses.dispose();
}, 200_000);

test('the tiles cover the map, and the far city is a small file', async () => {
	const { houses } = onDisk().tiles!;
	const all = new Set(tilesIn());
	for (const id of Object.keys(houses))
		if (id !== 'far') expect(all.has(id.split('-')[0]!)).toBe(true);
	expect(Object.keys(houses).length).toBeGreaterThan(150);
	const { size } = Bun.file(new URL(houses.far!));
	expect(size).toBeLessThan(450e3);
	for (const id of all) {
		const { minX, maxX, minZ, maxZ } = boxOf(id);
		expect([Math.round(maxX - minX), Math.round(maxZ - minZ)]).toEqual([409, 611]);
	}
});
