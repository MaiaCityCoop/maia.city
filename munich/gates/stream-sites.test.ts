// A place comes when somebody is near and goes when they have left, through the same door and under
// the same lid as the houses: three times in a row, with nothing left behind on the card, in the scene, in
// the way of whoever walks or in the picture. And none of them ever weighs more than it said.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { BoxGeometry, Mesh, type Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { heightField, type HeightMeta } from '../city/height';
import { readOutlines, Walls } from '../city/outlines';
import { load } from '../city/pack';
import { airFor } from '../engine/air';
import { masonry } from '../engine/landmarks/material';
import { loadPhotos, photos } from '../engine/materials';
import { brought, follow } from '../engine/move/comings';
import { Space } from '../engine/move/space';
import { landOf, readMap } from '../engine/opening';
import type { Frame } from '../engine/part';
import { type Kit, type Listed, PARTS } from '../engine/parts';
import { buildPeople } from '../engine/people';
import { Ahead } from '../engine/render/ahead';
import { Arrival } from '../engine/render/arrival';
import { lighten } from '../engine/render/carry';
import type { Pass } from '../engine/render/pipeline';
import { bodiesOfPart, type PartName } from '../engine/solid/register';
import { Standing } from '../engine/standing';
import { Stream } from '../engine/stream';
import { coming, HOUSES, POT, SITES, type SiteName } from '../engine/stream/budget';
import type { Weight } from '../engine/stream/contract';
import { Owned } from '../engine/stream/owned';
import { Site } from '../engine/stream/sites';
import { DAY, sunAt } from '../engine/sun';
import type { World } from '../film/types';
import { keepBook } from '../film/weight/card';
import { onDisk } from '../film/weight/count';
import { paperCanvas, paperPage } from '../film/weight/paper';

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
const arrays = () => {
	Bun.gc(true);
	return process.memoryUsage().external;
};
/** What is really held: the least of several counts, each after everything has had its turn that throws
 * something away a moment later. Rubbish that still lies about only ever adds to a count. */
const calm = async () => {
	let least = Infinity;
	for (let k = 0; k < 4; k++) {
		least = Math.min(least, arrays());
		await Bun.sleep(3);
	}
	return Math.min(least, arrays());
};
const [NOON, EVENING]: World[] = [
	{ hour: 14, season: 'summer', weather: 'clear' },
	{ hour: 20.5, season: 'summer', weather: 'clear' }
];
type Look = { world?: World; seconds?: number; only?: number };
/** Where nothing of what streams is near. */
const AWAY = [-2300, -1500] as const;

let kit: Kit;
beforeAll(async () => {
	const files = onDisk();
	const baked = await readMap(files);
	const { meta, arrays } = await load<HeightMeta>(files.terrain);
	const height = landOf(heightField(meta, arrays.cm as Int16Array), false);
	const walls = new Walls(readOutlines(baked.buildings.arrays));
	kit = { baked, height, walls, renderer } as unknown as Kit;
	// What a city has wherever one is: the surfaces of everything, the stone of all that is moulded,
	// its people and the table of all bodies and clothes. No place brings those or takes them away.
	await loadPhotos(renderer);
	for (const { value } of [photos.uPhoto, photos.uRelief, photos.uDepth])
		renderer.initTexture(value);
	const stone = new Mesh(new BoxGeometry(), masonry(renderer).material);
	const small = { rung: 'pocket', x: 0, z: 40 } as const;
	const left = new Set<PartName>(['gateways and yards']);
	const people = buildPeople({ ...kit, small, left, pass: () => () => {} });
	people.object.traverse((it) => void (it.frustumCulled = false));
	renderer.render(new Scene().add(stone, people.object), new PerspectiveCamera());
}, 60_000);

/** What a first visit adds for good: the table of all bodies and clothes grows by the few things that
 * only the guests of the English Garden have, and the page keeps how they are moulded and how they
 * sit. No second visit adds anything. */
const GARDEN = 'beer garden and temple hill';
const LEAVES = (name: SiteName): Weight =>
	name === GARDEN ? { card: 1e6, page: 7.5e6 } : { card: 0.3e6, page: 1.5e6 };
/** What the page's own count of its arrays goes to and fro by itself, between two visits. */
const DRIFTS = 2.5e6;

/** A city that has nothing but the places that stream. */
function town(list: readonly Listed[]) {
	const [scene, camera] = [new Scene(), new PerspectiveCamera(42, 402 / 714, 0.3, 9000)];
	const arrival = new Arrival(new Ahead(renderer, scene, camera, new Scene()));
	const standing = new Standing(scene, arrival);
	standing.show(['facades'], {});
	const space = new Space(kit.height, kit.walls.list, undefined, []);
	follow(standing, [], space);
	const stream = new Stream(renderer);
	const passes = new Set<Pass>();
	const stood = new Set<string>();
	const owned = new Owned();
	const comes = coming({ rung: 'pocket', tiles: {} });
	const join = (pass: Pass) => {
		passes.add(pass);
		return () => {
			passes.delete(pass);
			pass.dispose();
		};
	};
	const own = { ...kit, scene, comes, pass: join };
	for (const it of list)
		stream.add(
			new Site(it, own, {
				road: arrival.road,
				owned,
				frame: () => stream.frame,
				come: (part) => standing.come(part),
				go: (part) => standing.go(part),
				leave: (pass) => {
					passes.delete(pass);
					pass.dispose();
				},
				replace: (name, there) => void (there ? stood.add(name) : stood.delete(name)),
				bodies: (name) => brought(bodiesOfPart(name, { ...kit, list: kit.walls.list }))
			})
		);
	let time = 1200;
	/** The longest piece of work between two pictures, in milliseconds. */
	const worst = { step: 0 };
	/** Looks from one place, until all has come that belongs there; or only for so many pictures. */
	const looks = async (
		[x, z]: readonly [number, number],
		{ world = NOON, seconds = 0, only = Infinity }: Look = {}
	) => {
		camera.position.set(x, kit.height(x, z) + 1.7, z);
		camera.updateMatrixWorld();
		const sun = sunAt(DAY[world.season], world.hour);
		const air = airFor(world.season, world.weather, world.hour, sun);
		const plain = { camera, look: camera.position, above: 1.7, air, sun, quality: 'low' } as const;
		for (let k = 0; k < 4000; k++) {
			if (k >= only) return;
			const frame: Frame = { ...plain, dt: 1 / 30, time: (time += 1 / 30) };
			stream.update(frame);
			standing.look(frame);
			standing.rest(false);
			const from = performance.now();
			for (const part of standing.parts) part.update(frame);
			arrival.queue.work(4);
			worst.step = Math.max(worst.step, performance.now() - from);
			renderer.render(scene, camera);
			await new Promise((done) => setTimeout(done));
			if (k > seconds * 30 && stream.settled && !stream.keeper.busy) return;
		}
		throw new Error('it never came to rest');
	};
	return { stream, standing, space, scene, passes, stood, looks, worst };
}

const spotOf = ({ at, along }: Listed): readonly [number, number] => {
	const [x, z] = at ?? along![0]!;
	return [x + 12, z + 9];
};

for (const name of Object.keys(SITES) as SiteName[])
	test(`${name}: comes, is no heavier than it said, and goes without a trace, three times`, async () => {
		const listed = PARTS.find((it) => it.name === name)!;
		const city = town([listed]);
		await city.looks(AWAY);
		const objects = (): Object3D[] => [...city.scene.children];
		const state = () => [held(), objects().length, city.space.rooms.length, city.passes.size];
		const before = { card: held(), page: await calm(), state: state() };
		const [after, pages, programs]: [number[][], number[], number[]] = [[], [], []];
		for (let round = 0; round < 3; round++) {
			let most = 0;
			for (const world of [NOON, EVENING]) {
				await city.looks(spotOf(listed), { world, seconds: 3 });
				most = Math.max(most, held());
			}
			const page = (await calm()) - before.page;
			console.log(
				`${name}: ${((most - before.card) / 1e6).toFixed(1)} MB on the card, ` +
					`${(page / 1e6).toFixed(1)} MB of arrays, longest piece ${city.worst.step.toFixed(1)} ms`
			);
			expect(most - before.card).toBeLessThanOrEqual(SITES[name].card);
			expect(page).toBeLessThanOrEqual(SITES[name].page);
			expect([objects().length, city.stood.has(name)]).toEqual([1, true]);
			await city.looks(AWAY);
			expect(city.stood.size).toBe(0);
			after.push(state());
			pages.push(await calm());
			programs.push(renderer.info.programs!.length);
		}
		const [first, second, third] = after as [number[], number[], number[]];
		for (const it of [second, third]) expect(Math.abs(it[0]! - first[0]!)).toBeLessThan(1000);
		// A shader that nobody throws away stays for good, and all that its place was made of.
		expect([programs[1], programs[2]]).toEqual([programs[0], programs[0]]);
		expect(first[0]! - before.card).toBeLessThan(LEAVES(name).card);
		for (const it of after) expect(it.slice(1)).toEqual(before.state.slice(1));
		expect(pages[0]! - before.page).toBeLessThan(LEAVES(name).page + DRIFTS);
		expect(pages[2]! - pages[0]!).toBeLessThan(DRIFTS);
		expect(city.stream.keeper.taken).toEqual({ card: 0, page: 0 });
		city.stream.dispose();
	}, 120_000);

test('whoever turns round while a place is being built leaves nothing of it there', async () => {
	const list = PARTS.filter((it) => it.name === GARDEN);
	const city = town(list);
	await city.looks(AWAY);
	const before = held();
	const { keeper } = city.stream;
	const came: number[] = [];
	for (const only of [1, 4, 8, 12, 20, 40]) {
		await city.looks(spotOf(list[0]!), { only });
		came.push(city.scene.children.length);
		await city.looks(AWAY);
		expect([only, city.scene.children.length, keeper.taken.card]).toEqual([only, 0, 0]);
	}
	// It was not there yet when one left, or this would say nothing.
	expect(came[0]).toBe(0);
	expect(held() - before).toBeLessThan(LEAVES(GARDEN).card);
	city.stream.dispose();
}, 120_000);

test('the lid has room for the houses and for whatever can be near at once', () => {
	const list = PARTS.filter((it) => it.name in SITES);
	expect(list.map(({ name }) => name).sort()).toEqual(Object.keys(SITES).sort() as never);
	expect([...coming({ rung: 'pocket', tiles: {} })].sort()).toEqual(
		Object.keys(SITES).sort() as never
	);
	// The smallest city, the page at the lake and every computer have none that comes and goes.
	for (const files of [{ rung: 'bare', tiles: {} }, { tiles: {} }, { rung: 'pocket' }] as const)
		expect(coming(files).size).toBe(0);
	expect(coming({ rung: 'pocket', tiles: {}, lake: 'a' }).size).toBe(0);
	const HERE = 20e6;
	for (const { card, page } of Object.values(SITES)) {
		expect(card + HERE).toBeLessThanOrEqual(POT.card);
		expect(page).toBeLessThanOrEqual(POT.page);
	}
	expect(HOUSES.card).toBeLessThanOrEqual(POT.card);
});
