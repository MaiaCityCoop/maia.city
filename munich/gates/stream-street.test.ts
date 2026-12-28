// The furniture of all streets as a phone keeps it, a dozen bytes each, held against the plan the
// whole city is furnished by: thing by thing, in the picture, under the lamps, and as what stops
// whoever walks.
import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { readGreen } from '../bake/tiles/green/map';
import { furnished, keyOf, STREET } from '../bake/tiles/street';
import { airFor } from '../engine/air';
import { atOnce, type Frame } from '../engine/part';
import { halos } from '../engine/people/lamplight';
import { Library } from '../engine/people/library';
import { townOf } from '../engine/people/plan/kept';
import { PER_THING } from '../engine/people/thing-glsl';
import { Things } from '../engine/people/things';
import { LAKE } from '../engine/pocket';
import { bodyOfThing } from '../engine/solid/street';
import type { PartName } from '../engine/solid/register';
import { Stream } from '../engine/stream';
import { type Furniture, openStreet } from '../engine/stream/street';
import { Street, type StreetFile, type StreetMeta } from '../engine/stream/street/data';
import { DAY, sunAt } from '../engine/sun';
import { Solids } from '../engine/move/solids';
import { isPost, type Post } from '../engine/body';
import { keepBook } from '../film/weight/card';
import { paperCanvas, paperPage } from '../film/weight/paper';
import type { Season } from '../film/types';
import { asset } from './read';

setDefaultTimeout(400_000);
const back = paperPage();
afterAll(back);
const { baked, height, outlines } = readGreen();
const town = townOf({ baked, height, list: outlines });
const file = asset<StreetMeta>('street/things') as StreetFile;
const TAKERS = file.meta.takers as PartName[];
const canvas = paperCanvas(402, 714);
const book = keepBook(canvas.getContext('webgl2')!);
const renderer = new WebGLRenderer({ canvas });
const held = () => Object.values(book.held()).reduce((a, b) => a + b, 0);
const [scene, camera] = [new Scene(), new PerspectiveCamera(55, 402 / 714, 0.3, 9000)];
const spot = (kind: string, x: number, z: number) => `${kind} ${x.toFixed(1)} ${z.toFixed(1)}`;

/** Somebody at a place who looks the way `yaw` says. */
function eyeAt(x: number, z: number, above: number, yaw: number, season: Season, hour = 12): Frame {
	camera.position.set(x, height(x, z) + above, z);
	camera.rotation.set(above > 100 ? -0.8 : 0, yaw, 0, 'YXZ');
	camera.updateMatrixWorld();
	const [air, sun] = [airFor(season, 'clear', hour, sunAt(DAY[season], hour)), { dir: [0, 1, 0] }];
	const frame = { dt: 1 / 30, time: 5, camera, look: camera.position, above, air };
	return { ...frame, sun: sun as never, quality: 'low' };
}
const PLACES = [
	...([
		[0, 40],
		[-160, -26],
		[430, -640]
	] as const),
	...([
		[560, -1700],
		[-1950, 300],
		[1149, -1388]
	] as const)
];

describe('everything along the streets, for a phone', () => {
	const street = new Street(file);
	const near = (i: number) => street.thing(i);

	test('with all places there it is the plan of the whole city, thing by thing', () => {
		for (const name of TAKERS) street.replace(name, true);
		const by = Map.groupBy(town.things, (t) => spot(t.kind, t.x, t.z));
		const wrong: unknown[] = [];
		let many = 0;
		for (let i = 0; i < street.count; i++) {
			if (!street.isThere(i)) continue;
			many++;
			const own = near(i);
			const same = [-0.05, 0, 0.05].flatMap((a) =>
				[-0.05, 0, 0.05].flatMap((b) => by.get(spot(own.kind, own.x + a, own.z + b)) ?? [])
			);
			const twin = same.find((t) => {
				const foot = height(t.x, t.z) + town.floor.lift(t.x, t.z) + t.y;
				const turn = Math.cos(own.heading - t.heading);
				return (
					Math.hypot(t.x - own.x, foot - own.y, t.z - own.z) < 0.002 &&
					turn > 0.9999999 &&
					Math.abs(t.long - own.long) < 0.006
				);
			});
			if (!twin) wrong.push(own);
		}
		expect(wrong.slice(0, 3)).toEqual([]);
		expect(many).toBe(town.things.length);
		expect(many).toBeGreaterThan(5000);
	});

	test('without a place stands what the plan has there, and nothing it brings', () => {
		for (const name of [TAKERS[1]!, LAKE.name]) {
			for (const it of TAKERS) street.replace(it, it !== name);
			const plan = furnished(new Set([name])).map((t) => spot(t.kind, t.x, t.z));
			const mine = Array.from({ length: street.count }, (_, i) => i)
				.filter((i) => street.isThere(i))
				.map(near);
			expect(mine.length).toBe(plan.length);
			const left = new Set(plan);
			const lost = mine.filter((t) => !left.has(spot(t.kind, t.x, t.z)));
			// A thing on the line between two tenths of a metre may be written either way.
			expect(lost.length / mine.length).toBeLessThan(0.02);
		}
		expect(new Set(town.things.map(keyOf)).size).toBe(town.things.length);
	});

	test('all of it weighs next to nothing', async () => {
		expect(street.weight / street.count).toBeLessThan(15);
		expect(Bun.file(`${STREET}things.bin`).size).toBeLessThan(500_000);
	});
});

async function opened(): Promise<{ stream: Stream; own: Furniture }> {
	const stream = new Stream(renderer);
	const how = { turn: atOnce, there: TAKERS };
	const own = await openStreet({ pass: () => () => {} }, stream, `file://${STREET}things.bin`, how);
	scene.add(own.object);
	return { stream, own };
}

test('what is drawn is what the whole city draws, lamps and all', async () => {
	const { stream, own } = await opened();
	const all = new Things(town.things, new Library(), town.floor, height, {});
	for (const season of ['summer', 'winter'] as const)
		for (const [x, z] of PLACES)
			for (const [above, yaw] of [
				[1.7, 0],
				[1.7, 2],
				[300, 4]
			] as const) {
				const frame = eyeAt(x, z, above, yaw, season);
				own.update(frame);
				all.update(frame);
				const mine = own.object.children[0]!.children as Things['drawn'][];
				expect([x, z, yaw, mine[0]!.used]).toEqual([x, z, yaw, all.drawn.used]);
				expect(mine[1]!.used).toBe(all.shadows.used);
				expect(mine[0]!.lost).toBe(0);
			}
	const lamps = (mesh: { geometry: { attributes: object } }) => {
		const { at, how } = mesh.geometry.attributes as Record<string, { array: Float32Array }>;
		const rows = Array.from({ length: how!.array.length / 3 }, (_, i) =>
			[...at!.array.subarray(i * 4, i * 4 + 4), ...how!.array.subarray(i * 3, i * 3 + 3)]
				.map((v) => v.toFixed(1))
				.join(' ')
		);
		return rows.sort();
	};
	const [mine, theirs] = [lamps(own.object.children[1] as never), lamps(halos(all))];
	const lost = theirs.filter((row) => !new Set(mine).has(row));
	expect(theirs.length).toBeGreaterThan(1000);
	expect(lost.length / theirs.length).toBeLessThan(0.05);
	scene.remove(own.object);
	own.dispose();
	stream.dispose();
	all.dispose();
});

test('it stops whoever walks where the whole city does, and tables only while they are out', async () => {
	const { stream, own } = await opened();
	for (const season of ['summer', 'winter'] as const)
		for (const [x, z] of PLACES) {
			const frame = eyeAt(x, z, 1.7, 0, season);
			stream.update(frame);
			own.update(frame);
			const bodies = town.things
				.filter((t) => Math.hypot(t.x - x, t.z - z) < 30 && !(t.summer && season === 'winter'))
				.flatMap((t) => bodyOfThing(t, height(t.x, t.z) + t.y));
			const all = new Solids(
				bodies.filter((b) => !isPost(b)) as never,
				bodies.filter(isPost) as Post[]
			);
			const [a, b] = [0, 1].map(() => ({ nx: 0, ny: 0, nz: 0, depth: 0 }));
			const mine = own.indoors.solids!()!;
			let hits = 0;
			for (let u = -25; u < 25; u += 0.37)
				for (let v = -25; v < 25; v += 0.41) {
					const y = height(x + u, z + v);
					const [one, two] = [
						all.stands(x + u, z + v, 0.25, y + 0.2, y + 1.7, a!),
						mine.stands(x + u, z + v, 0.25, y + 0.2, y + 1.7, b!)
					];
					hits += Number(one);
					if (Math.max(a!.depth, b!.depth) > 0.01) expect([u, v, two]).toEqual([u, v, one]);
				}
			if (x === 0 && season === 'summer') expect(hits).toBeGreaterThan(20);
		}
	scene.remove(own.object);
	own.dispose();
	stream.dispose();
});

test('on the card it is light, and nothing of it is left when it goes', async () => {
	const before = held();
	const { stream, own } = await opened();
	for (const hour of [12, 23]) {
		own.update(eyeAt(0, 40, 1.7, 0, 'summer', hour));
		renderer.render(scene, camera);
	}
	expect(held() - before).toBeLessThan(5e6);
	own.replace(TAKERS[1]!, false);
	own.replace(TAKERS[1]!, true);
	renderer.render(scene, camera);
	scene.remove(own.object);
	own.dispose();
	stream.dispose();
	renderer.render(scene, camera);
	expect(held() - before).toBeLessThan(200_000);
	expect(own.things.count * PER_THING * 16).toBeLessThan(3e6);
});
