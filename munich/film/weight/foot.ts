// Opens the city as a phone does, lets somebody walk in it, and says what the page holds then besides
// the card: arrays, and the objects of the language itself, which no other scales here count. A
// quarter of a million pairs of numbers weigh more than the houses they describe.
//
//   bun munich/film/weight/foot.ts [lake|fair|goal|gate] [json]
import { heapStats } from 'bun:jsc';
import type { BufferGeometry, Mesh, ShaderMaterial } from 'three';
import { City } from '../../engine/city';
import { reflect } from '../../engine/governor';
import { loadPhotos } from '../../engine/materials';
import type { Moving } from '../../engine/move';
import { placedAt } from '../../engine/move/camera';
import { newWish } from '../../engine/move/wish';
import { ALL } from '../../ui/explore';
import { visiting } from '../../ui/visit';
import { place, type View } from '../../engine/zoom';
import type { World } from '../types';
import { keepBook } from './card';
import { HOMES, type Home, onDisk } from './count';
import { paperCanvas, paperPage } from './paper';

/** Bytes on the card, in arrays and in objects, and how many objects there are. */
export type Weight = { card: number; arrays: number; objects: number; many: number };
export type OnFoot = {
	/** The city stands; somebody has walked in it for ten seconds. */
	stands: Weight;
	walks: Weight;
	/** How often the table of all people's bodies and clothes, 19 MB, went to the card once more
	 * because somebody laid their things behind it after the city stood. */
	sent: number;
	/** Milliseconds of the processor's time for each piece in which the walker was made. */
	pieces: number[];
	/** The kinds of objects there are most of. */
	kinds: string[];
};

const NOON: World = { hour: 10, season: 'summer', weather: 'clear' };
const [WIDE, HIGH] = [402, 714];
const breath = () => new Promise<void>((done) => setTimeout(done));

/** The table everybody in the street is drawn from, and how often it has been written. */
function tableOf({ scene }: City): { version: number } {
	let found: { version: number } | undefined;
	scene.traverse((o) => {
		const { material } = o as Mesh<BufferGeometry, ShaderMaterial>;
		found ??= material?.uniforms?.uLibrary?.value ?? undefined;
	});
	return found!;
}

/** The walker as the page makes them, and how long each piece took. In a function of its own: whoever
 * still holds the work holds all that it went through. */
async function walker(city: City, view: View): Promise<{ moving: Moving; pieces: number[] }> {
	const pieces: number[] = [];
	const making = visiting(city, view);
	for (;;) {
		const from = process.cpuUsage().user;
		const { done, value } = making.next();
		pieces.push((process.cpuUsage().user - from) / 1000);
		if (done) return { moving: value.moving, pieces };
		await breath();
	}
}

export async function onFoot(
	home?: Home,
	told: (line: string) => void = () => {}
): Promise<OnFoot> {
	const back = paperPage();
	try {
		const canvas = paperCanvas(WIDE, HIGH);
		const book = keepBook(canvas.getContext('webgl2')!);
		const weigh = (): Weight => {
			// Twice: what the first one frees may have held something else.
			for (let i = 0; i < 2; i++) Bun.gc(true);
			const { textures, surfaces, buffers } = book.held();
			const { heapSize, extraMemorySize, objectCount } = heapStats();
			return {
				card: textures + surfaces + buffers,
				arrays: process.memoryUsage().external,
				objects: heapSize - extraMemorySize,
				many: objectCount
			};
		};
		const city = new City(canvas);
		const [x, z] = home ? HOMES[home] : [0, 40];
		const over: View = { x, z, zoom: 0.3, yaw: 0, tilt: 0 };
		city.begins = over;
		let time = 1200;
		const draw = (seen: Parameters<City['stand']>[0], dt = 1 / 20) => {
			city.quality = 'low';
			reflect(false);
			city.set(NOON, NOON.hour, dt);
			city.stand(seen);
			city.draw((time += dt), dt);
		};
		const looks = () => draw(place(over, city.height, city.walls));
		await city.open({ ...onDisk(), light: true, rung: 'pocket' });
		city.show(ALL);
		city.size(WIDE, HIGH, 1);
		await loadPhotos(city.renderer);
		for (let i = 0; i < 30; i++, await breath()) looks();
		const stands = weigh();
		const { version } = tableOf(city);
		told(said('it stands', stands));

		const { moving, pieces } = await walker(city, { ...over, zoom: 0 });
		moving.object.visible = true;
		const wish = { ...newWish(), ahead: 1 };
		for (let i = 0; i < 200; i++, await breath()) {
			moving.step(wish, 1 / 20, time);
			moving.update(time);
			draw(placedAt(moving.mover.cam));
		}
		const walks = weigh();
		told(said('somebody walks', walks));
		const kinds = Object.entries(heapStats().objectTypeCounts)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 12)
			.map(([kind, many]) => `${many} ${kind}`);
		return { stands, walks, sent: tableOf(city).version - version, pieces, kinds };
	} finally {
		reflect(true);
		back();
	}
}

const MB = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;
const said = (when: string, { card, arrays, objects, many }: Weight): string =>
	`${when}: ${MB(card)} on the card, ${MB(arrays)} of arrays, ${MB(objects)} in ${many} objects`;

if (import.meta.main) {
	const home = (Object.keys(HOMES) as Home[]).find((name) => process.argv.includes(name));
	const found = await onFoot(home, console.error);
	if (process.argv.includes('json')) console.log(JSON.stringify(found));
	else {
		const long = [...found.pieces].sort((a, b) => b - a).slice(0, 8);
		console.log(`${found.pieces.length} pieces, the longest ${long.map(Math.round).join(', ')} ms`);
		console.log(`the people's table went to the card ${found.sent} times more`);
		console.log(found.kinds.join('\n'));
	}
	process.exit(0);
}
