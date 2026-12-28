// A page opens on Marienplatz, twelve hundred metres from the Isar, and somebody walks to the river
// and along it, from the Luitpoldbrücke to the railway bridge at Braunau. At every step, and in every
// frame of it: where the water of a tile is there, the bridge over it is there as well, with its
// street at the height people stand on. And each bridge carries whoever walks over it.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import {
	MeshBasicMaterial,
	PerspectiveCamera,
	Raycaster,
	Scene,
	Vector3,
	WebGLRenderer
} from 'three';
import type { Pt } from '../city/geo';
import { tileAt } from '../city/tile';
import { readOutlines, Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { Space } from '../engine/move/space';
import { standing, walk } from '../engine/move/walk';
import { newWish } from '../engine/move/wish';
import { atOnce, type Frame, type Part } from '../engine/part';
import { type Kit, PARTS } from '../engine/parts';
import { split } from '../engine/pocket';
import { Ahead } from '../engine/render/ahead';
import { Arrival } from '../engine/render/arrival';
import { lighten } from '../engine/render/carry';
import { DECKS, deckOf, onMapAt } from '../engine/riverside/decks';
import { bodiesOf } from '../engine/solid/register';
import { Standing } from '../engine/standing';
import { coming, POT, SITES } from '../engine/stream/budget';
import { under } from '../engine/stream/contract';
import { QUARTER } from '../engine/stream/ground/data';
import { sheetMesh } from '../engine/stream/ground/sheet';
import { type Opened, openStream } from '../engine/stream/open';
import { type PlainMeta, plainOf } from '../engine/stream/stone/plain';
import { DAY, sunAt } from '../engine/sun';
import { onDisk } from '../film/weight/count';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { asset } from './read';
import { whole } from './stream-ground/map';
import { sheet } from './stream-water/map';

setDefaultTimeout(300_000);
const back = paperPage();
lighten(true, 'pocket');
afterAll(() => {
	lighten(false);
	back();
});

const renderer = new WebGLRenderer({ canvas: paperCanvas(402, 714) });
const camera = new PerspectiveCamera(55, 402 / 714, 0.3, 9000);
let city: Opened;
let kit: Kit;
let space: Space;
const MARIENPLATZ = { x: 0, z: 40 };

beforeAll(async () => {
	const { baked, height, shades } = whole();
	const files = { ...onDisk(), lake: undefined, light: true, rung: 'pocket' } as const;
	const scene = new Scene();
	const arrival = new Arrival(new Ahead(renderer, scene, camera, new Scene()));
	const list = readOutlines(baked.buildings.arrays);
	const walls = new Walls(list);
	// Beer gardens and monuments come and go as well; stream-sites.test.ts builds them.
	const parts = PARTS.filter(({ name }) => !(name in SITES));
	const comes = coming(files);
	const { left, small } = split(parts, MARIENPLATZ, 'pocket', comes);
	kit = {
		// The city lets go of the map of the rivers while it opens; these gates ask it afterwards.
		baked: { ...baked },
		height,
		walls,
		renderer,
		scene,
		left,
		small,
		comes,
		turn: atOnce
	} as unknown as Kit;
	kit.pass = () => () => {};
	const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	const pipeline = { leave() {} } as never;
	const into = { arrival, standing: new Standing(scene, arrival), pipeline, kit, air };
	const own = { ...kit, baked: { ...baked } };
	city = (await openStream(own, files, parts, into, { shades }))!;
	const bodies = bodiesOf({ height, list, baked }, false, kit.left);
	space = new Space(height, list, undefined, bodies);
	for (const part of [city.houses, ...city.grown.parts] as (Part & {
		indoors?: Space['rooms'][0];
	})[])
		if (part.indoors) space.enter(part.indoors);
}, 300_000);

const breath = () => new Promise<void>((done) => setTimeout(done));
function frameAt(x: number, y: number, z: number): Frame {
	camera.position.set(x, y + 1.7, z);
	camera.updateMatrixWorld();
	const [air, sun] = [airFor('summer', 'clear', 12, sunAt(DAY.summer, 12)), { dir: [0, 1, 0] }];
	const above = camera.position.y - kit.height(x, z);
	const frame = { dt: 1 / 30, time: 5, camera, look: camera.position, above, air };
	return { ...frame, sun: sun as never, quality: 'low' };
}
/** What a city does in a frame, as far as rivers, houses and bridges go (engine/city.ts, draw). */
function draw(frame: Frame): void {
	city.stream.update(frame);
	city.rivers!.part.pour();
	city.houses.update(frame);
	city.grown.bridges!.update(frame);
}

/** Every deck with the places on it under which there is water, and the tiles that bring it. */
type Over = { name: string; wet: { at: Pt; tile: string }[] };
const over = (): Over[] =>
	DECKS.map((deck) => {
		const long = Math.hypot(deck.to[0] - deck.from[0], deck.to[1] - deck.from[1]);
		const wet: Over['wet'] = [];
		for (let s = 1; s < long; s += 2)
			for (const v of [-0.4, 0, 0.4]) {
				const at = onMapAt(deck, s, v * deck.wide);
				if (sheet().read(...at) && sheet().here.edge > 0)
					wet.push({ at, tile: tileAt(...at, QUARTER) });
			}
		return { name: deck.name, wet };
	});
let decks: Over[] = [];

/** Bridges of which some water is seen and which are not seen themselves. */
function missing(): string[] {
	const { basin } = city.rivers!;
	const { part, object } = city.grown.bridges!;
	const street = object.getObjectByName('streets on bridges')!;
	const seen = new Set(
		part.object.children
			.filter(({ visible }) => visible)
			.map(({ name }) => name.slice(0, name.lastIndexOf(' ')))
	);
	const wet = decks.filter(({ wet }) => wet.some(({ tile }) => basin.has(tile)));
	for (const { name } of wet) crossed.add(name);
	return wet.map(({ name }) => name).filter((name) => !seen.has(name) || !street.visible);
}
const crossed = new Set<string>();

test('the street on every bridge lies where people stand, wherever there is water below', () => {
	decks = over();
	const { height } = whole();
	const [streets] = plainOf(asset<PlainMeta>('tiles/stone/riverside/upon'));
	const street = sheetMesh(streets!, new MeshBasicMaterial());
	const ray = new Raycaster();
	const holes: string[] = [];
	let many = 0;
	for (const { name, wet } of decks)
		for (const { at } of wet.filter((_, i) => i % 5 === 0)) {
			const y = height(...at);
			ray.set(new Vector3(at[0], y + 3, at[1]), new Vector3(0, -1, 0));
			const [hit] = ray.intersectObject(street);
			many++;
			// A carriageway lies a kerb lower than the pavement.
			if (!hit || Math.abs(hit.point.y - y) > 0.15) holes.push(`${name} ${at.map(Math.round)}`);
		}
	expect(holes).toEqual([]);
	expect(many).toBeGreaterThan(200);
});

const middle = (name: Parameters<typeof deckOf>[0]): Pt => {
	const { from, to } = deckOf(name);
	return [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
};
/** Along the river, from bridge to bridge. */
const WAY: Pt[] = [
	[0, 40],
	...(
		[
			...(['Luitpoldbrücke', 'Maximiliansbrücke', 'Kabelsteg', 'Äußere Ludwigsbrücke'] as const),
			...([
				'Zenneckbrücke',
				'Corneliusbrücke',
				'Reichenbachbrücke',
				'Wittelsbacherbrücke'
			] as const),
			'Braunauer Eisenbahnbrücke' as const
		] as const
	).map(middle)
];
const STEP = 25;
function* places(): Generator<Pt> {
	for (let i = 1; i < WAY.length; i++) {
		const [[ax, az], [bx, bz]] = [WAY[i - 1]!, WAY[i]!];
		const many = Math.ceil(Math.hypot(bx - ax, bz - az) / STEP);
		for (let k = 0; k < many; k++) yield [ax + ((bx - ax) * k) / many, az + ((bz - az) * k) / many];
	}
	yield WAY.at(-1)!;
}

test('walking along the Isar nobody ever sees water under a bridge that is not there', async () => {
	let steps = 0;
	for (const [x, z] of places()) {
		const frame = frameAt(x, kit.height(x, z), z);
		for (let k = 0; k < 600; k++) {
			draw(frame);
			expect([x, z, missing()]).toEqual([x, z, []]);
			await breath();
			// Every third place is left while the city is still coming.
			if (k > 1 && (steps % 3 === 2 ? k > 4 : city.stream.settled)) break;
		}
		const { taken, limits } = city.stream.keeper;
		expect([x, z, under(taken, limits)]).toEqual([x, z, true]);
		steps++;
	}
	expect(steps).toBeGreaterThan(180);
	// The walk did come to the water of the bridges it passes.
	for (const name of ['Luitpoldbrücke', 'Reichenbachbrücke', 'Braunauer Eisenbahnbrücke'])
		expect([...crossed]).toContain(name);
	expect(crossed.size).toBeGreaterThan(14);
	const { worst } = city.stream.keeper;
	console.log('the most of all that streams', worst, 'of', POT);
});

test('every bridge carries whoever walks over it, far from where the page opened', async () => {
	const [wish, told] = [{ ...newWish(), ahead: 1, fast: 1 }, [] as unknown[]];
	for (const { name, from, to } of DECKS) {
		// Its two ends lie at the foot of other stairs (gates/journey.test.ts leaves it out as well).
		if (name === 'Wehrsteg') continue;
		const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
		const w = standing(from[0], kit.height(...from), from[1]);
		w.yaw = Math.atan2(to[0] - from[0], from[1] - to[1]);
		const frame = frameAt(w.x, w.y, w.z);
		for (
			let k = 0;
			k < 900 && !(k > 3 && city.stream.settled && !city.houses.indoors.waiting);
			k++
		) {
			draw(frame);
			await breath();
		}
		let low = 0;
		for (let t = 0; t < 30 * (long / 4 + 8); t++) {
			walk(w, wish, 1 / 30, space);
			low = Math.max(low, Math.abs(space.height(w.x, w.z) - w.y));
			if (t % 10 === 0) {
				draw(frameAt(w.x, w.y, w.z));
				expect([name, missing()]).toEqual([name, []]);
				await breath();
			}
			if (Math.hypot(w.x - from[0], w.z - from[1]) > long - 1) break;
		}
		const over = Math.hypot(w.x - to[0], w.z - to[1]) < 6;
		if (!over || low > 0.6) told.push([name, over, low, w.x, w.z]);
		expect([name, city.grown.bridges!.indoors.moulded]).toEqual([
			name,
			expect.arrayContaining([name, `${name}, below`])
		]);
	}
	expect(told).toEqual([]);
});
