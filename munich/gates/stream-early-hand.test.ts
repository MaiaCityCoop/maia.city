// The whole city takes over from the first picture while somebody walks in it: there is ground under
// their feet and there are houses before their eyes in every single frame, nothing of the map is
// fetched before they can move, and in the end nothing of the first picture is left behind.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { City, type Files } from '../engine/city';
import { newWish } from '../engine/move/wish';
import { First } from '../engine/stream/early';
import type { Walker } from '../engine/stream/early/walker';
import { onDisk, PHONE } from '../film/weight/count';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { ALL } from '../ui/controls';
import { carried } from '../ui/stay/picked';

const FRAME = 1 / 30;
const NOON = { hour: 10, season: 'summer', weather: 'clear' } as const;
const START = { x: 0, z: 40, zoom: 0, yaw: 1, tilt: 0 };

const real = globalThis.fetch;
let back: () => void;
let asked: string[] = [];
beforeAll(() => {
	back = paperPage();
	const notes = async (url: string) => {
		asked.push(url.split('/').slice(-2).join('/'));
		return real(url);
	};
	globalThis.fetch = notes as never;
});
afterAll(() => {
	globalThis.fetch = real;
	back();
});

/** Opens a city as the page does (ui/open.ts), walks from the first moment on and looks at every
 * frame. */
async function walks(files: Files) {
	asked = [];
	const first = new First(paperCanvas(PHONE.wide, PHONE.high));
	first.size(PHONE.wide, PHONE.high);
	let [drawn, walker, over, time]: [First | City, Walker | undefined, boolean, number] = [
		...([first, undefined, false, 1200] as const)
	];
	const seen = { frames: 0, holes: [] as string[], jump: 0, before: 0, alone: 0 };
	const frame = () => {
		drawn.set(NOON, NOON.hour, FRAME);
		if (walker) {
			const { x: wasX, z: wasZ } = walker.mover.cam;
			const { x, y, z, yaw, pitch } = walker.step({ ...newWish(), ahead: 1 }, FRAME, time);
			// Before the first step nobody was anywhere.
			if (seen.frames) seen.jump = Math.max(seen.jump, Math.hypot(x - wasX, z - wasZ));
			const look = [x + Math.sin(yaw), y + Math.sin(pitch), z - Math.cos(yaw)] as const;
			drawn.stand({ eye: [x, y, z], look: [...look], fov: 50 });
		}
		drawn.draw((time += FRAME), FRAME);
		if (!walker) return;
		seen.frames++;
		const there = (layer: string) =>
			first.standing.parts.filter((it) => it.layer === layer && it.object.visible);
		const houses = there('blocks').length + there('facades').length;
		if (!there('map').length || !houses) seen.holes.push(`${seen.frames}: ${houses} houses`);
	};
	let looks = false;
	const goes = (async () => {
		for (; !over; await new Promise((done) => setTimeout(done))) if (looks) frame();
	})();
	await first.open(files, START, {
		seen() {
			first.show(ALL);
			looks = true;
		},
		moves(it) {
			walker = it;
			seen.before = asked.length;
		},
		late() {}
	});
	const early = asked.slice(0, seen.before);
	const { stream } = first;
	const city = new City(first);
	city.begins = START;
	drawn = city;
	await city.open(files, () => {});
	for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done));
	over = true;
	await goes;
	const names = city.standing.parts.map(({ object }) => object.name);
	return { city, early, first, names, seen, stream };
}

const small = () => carried(onDisk(), 'pocket', 'auto', true);
/** Without whatever moves or grows: this is about houses, their faces and the ground. */
const UNSEEN = ['trees', 'traffic', 'people', 'rooms'] as const;

test('on a phone the city goes on with the stream and the houses that are there', async () => {
	const { city, early, first, names, seen, stream } = await walks({
		...small(),
		unseen: [...UNSEEN]
	});
	expect(early.filter((it) => !/^(assets\/(terrain|early)|tiles\/)/.test(it))).toEqual([]);
	console.log(`${early.length} files before one moves, ${seen.frames} frames while it was built`);
	expect(seen.frames).toBeGreaterThan(20);
	expect(seen.holes).toEqual([]);
	// Nobody is set down somewhere else when the ground or the walls change under them.
	expect(seen.jump).toBeLessThan(0.5);
	expect(names).not.toContain('first ground');
	expect(names.filter((name) => name === 'blocks')).toHaveLength(1);
	expect(city.stream).toBe(stream);
	expect([city.camera, city.renderer]).toEqual([first.camera, first.renderer]);
	expect(city.arrival.watched).toBe(false);
}, 400_000);

test('a computer walks among them too, until its own houses stand with their faces', async () => {
	const { city, early, first, names, seen } = await walks({ ...onDisk(), unseen: [...UNSEEN] });
	expect(early.filter((it) => !/^(assets\/(terrain|early)|tiles\/)/.test(it))).toEqual([]);
	console.log(`${early.length} files before one moves, ${seen.frames} frames while it was built`);
	expect(seen.holes).toEqual([]);
	expect(seen.jump).toBeLessThan(0.5);
	expect(names).not.toContain('first ground');
	expect(names).not.toContain('first houses');
	expect([city.stream, first.stream, first.houses]).toEqual([undefined, undefined, undefined]);
	// They have their faces, not the ones of the tiles.
	const faces = city.standing.parts.find(({ object }) => object.name === 'faces')!;
	expect(faces.object.children.length).toBeGreaterThan(5);
}, 400_000);
