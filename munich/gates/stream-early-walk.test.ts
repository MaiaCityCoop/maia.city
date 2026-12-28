// Whoever opens the page may set off at once, in any direction, long before the city stands: they
// have the heights of the first picture under their feet and the walls of the houses around them.
// Here somebody does so on the files as they lie on the disk, and the map says where they were.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Files } from '../engine/city';
import { openPassages } from '../engine/landmarks/passages';
import { Space } from '../engine/move/space';
import { newWish } from '../engine/move/wish';
import { landOf } from '../engine/opening';
import { bodiesOfPart } from '../engine/solid/register';
import { First } from '../engine/stream/early';
import { goesOn, type Walker } from '../engine/stream/early/walker';
import { onDisk, PHONE } from '../film/weight/count';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { PLACES } from '../ui/places';
import { arrives } from '../ui/link';
import { ground, outlines } from './read';

const breath = () => new Promise<void>((done) => setTimeout(done));
const NOON = { hour: 10, season: 'summer', weather: 'clear' } as const;
const FRAME = 1 / 30;
let back = () => {};
let first: First;
let walker: Walker;
/** Bytes of everything that was fetched before anybody could move, and the names. */
const came: string[] = [];
let bytes = 0;
let time = 100;

const draws = () => {
	const { eye, look } = lens();
	first.set(NOON, 10, FRAME);
	first.stand({ eye, look, fov: 50 });
	first.draw((time += FRAME), FRAME);
};
const lens = () => {
	const opens = { x: 0, y: first.height(0, 40) + 1.7, z: 40, yaw: 0, pitch: 0 };
	const { x, y, z, yaw, pitch } = walker?.mover.cam ?? opens;
	const eye: [number, number, number] = [x, y, z];
	const look: typeof eye = [x + Math.sin(yaw), y + Math.sin(pitch), z - Math.cos(yaw)];
	return { eye, look };
};

beforeAll(async () => {
	back = paperPage();
	const real = globalThis.fetch;
	const counts = async (url: string) => {
		const answer = await real(url);
		const { byteLength } = await answer.clone().arrayBuffer();
		bytes += byteLength;
		came.push(url.split('/').at(-1)!);
		return answer;
	};
	globalThis.fetch = counts as never;
	first = new First(paperCanvas(PHONE.wide, PHONE.high));
	first.size(PHONE.wide, PHONE.high);
	const files = { ...onDisk(), light: true, rung: 'pocket' } as Files;
	let looks = true;
	const opened = first.open(
		files,
		{ x: 0, z: 40, zoom: 0, yaw: 0, tilt: 0 },
		{
			seen: () => {
				first.show(['map', 'blocks', 'weather']);
				void (async () => {
					for (; looks; await breath()) draws();
				})();
			},
			moves: (it) => {
				walker = it;
				looks = false;
			},
			late: () => {}
		}
	);
	await opened;
	globalThis.fetch = real;
}, 100_000);
afterAll(() => {
	first.stream?.dispose();
	back();
});

test('three files and a few tiles, a megabyte in all, are what one waits for', () => {
	expect(came.slice(0, 3).sort()).toEqual(['early.bin', 'far.bin', 'terrain.bin']);
	expect(came.slice(3).every((name) => /^\d+(-\d+)?\.bin$/.test(name))).toBe(true);
	console.log(`${came.length} files, ${(bytes / 1e6).toFixed(2)} MB before one can move`);
	expect(bytes).toBeLessThan(1.4e6);
});

/** Lets the tiles around somebody come. */
async function settles(): Promise<void> {
	for (
		let i = 0;
		i < 4000 &&
		!(first.houses!.indoors.here(walker.mover.cam.x, walker.mover.cam.z) && first.stream!.settled);
		i++
	) {
		walker.step(newWish(), FRAME, time);
		draws();
		await breath();
	}
}

test('whoever sets off in any direction meets walls where the map has some, and never the ground', async () => {
	const land = landOf(ground(), true);
	const { list } = outlines();
	openPassages(list);
	const map = new Space(land, list, undefined, bodiesOfPart('houses', { height: land, list }));
	const starts = PLACES.slice(0, 5).map(({ at: [x, z] }) => ({ x, z }));
	let [steps, inside, under, metres] = [0, 0, 0, 0];
	for (const at of starts)
		for (let k = 0; k < 4; k++) {
			arrives(walker.mover, { ...at, zoom: 0, yaw: (k * Math.PI) / 2 + 0.4, tilt: 0 }, walker.town);
			await settles();
			const { x: fromX, z: fromZ } = walker.mover.cam;
			const wish = { ...newWish(), ahead: 1, fast: 1 };
			for (let i = 0; i < 12 / FRAME; i++) {
				const { x, y, z } = walker.step(wish, FRAME, time);
				if (i % 5) {
					time += FRAME;
					continue;
				}
				draws();
				await breath();
				steps++;
				if (y < land(x, z) + 1) under++;
				if (!map.free(x, y - 1.7, z, 0.2, 1.6)) inside++;
			}
			const { x, z } = walker.mover.cam;
			metres += Math.hypot(x - fromX, z - fromZ);
		}
	console.log(
		`${steps} looks on ${metres.toFixed(0)} m as the crow flies: ${inside} in a house, ${under} under the ground`
	);
	expect(metres).toBeGreaterThan(400);
	expect(under).toBe(0);
	expect(inside).toBe(0);
}, 100_000);

test('from above one goes anywhere and hangs over the roofs, not in them', async () => {
	for (const at of [
		{ x: 0, z: 40 },
		{ x: 1206, z: -1700 },
		{ x: -2002, z: 751 }
	]) {
		arrives(walker.mover, { ...at, zoom: 0.4, yaw: 1, tilt: 0 }, walker.town);
		for (let i = 0; i < 60; i++) {
			walker.step(newWish(), FRAME, (time += FRAME));
			draws();
			await breath();
		}
		const { x, y, z } = walker.mover.cam;
		expect(walker.mover.view.zoom).toBeCloseTo(0.4);
		expect(y).toBeGreaterThan(Math.max(first.height(x, z), first.walls!.roof(x, z) ?? 0) + 1);
	}
}, 60_000);

test('somebody else takes over in the middle of a step', () => {
	const { mover } = walker;
	const next = { ...structuredClone({ ...mover }), calm: 0, x: 1 } as unknown as typeof mover;
	next.view.x = 5000;
	goesOn(next, mover);
	expect([next.view.x, next.cam.x, next.aim]).toEqual([mover.view.x, mover.cam.x, mover.aim]);
	// What each keeps for itself: how calm its pictures are is asked of the machine.
	expect(next.calm).toBe(0);
});
