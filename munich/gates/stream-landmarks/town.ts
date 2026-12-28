// A phone's city with nothing in it but its houses and what is moulded of stone, on a card of paper:
// opened by the city's own opening (engine/stream/open.ts), so nothing stands here by other rules.
import { type Object3D, PerspectiveCamera, Scene, type WebGLRenderer } from 'three';
import { heightField, type HeightMeta } from '../../city/height';
import { readOutlines, Walls } from '../../city/outlines';
import { load } from '../../city/pack';
import { airFor } from '../../engine/air';
import { follow } from '../../engine/move/comings';
import type { Offers } from '../../engine/move/offers';
import { Space } from '../../engine/move/space';
import { landOf, makeRoom, readMap } from '../../engine/opening';
import type { Frame } from '../../engine/part';
import { type Kit, PARTS } from '../../engine/parts';
import { split } from '../../engine/pocket';
import { Ahead } from '../../engine/render/ahead';
import { Arrival } from '../../engine/render/arrival';
import type { Pipeline } from '../../engine/render/pipeline';
import { bodiesOf } from '../../engine/solid/register';
import { Standing } from '../../engine/standing';
import { coming } from '../../engine/stream/budget';
import type { Landmarks } from '../../engine/stream/landmarks';
import { openStream } from '../../engine/stream/open';
import { DAY, sunAt } from '../../engine/sun';
import { onDisk } from '../../film/weight/count';

/** A worker that is as slow as a phone's, however busy this machine is: it does one thing at a time,
 * and each takes it a whole picture. */
function slowly(parts: readonly { build: (...ask: never[]) => Promise<unknown> }[]) {
	const row: { made: Promise<unknown>; go: () => void }[] = [];
	for (const part of parts) {
		const build = part.build.bind(part);
		part.build = (...ask) => {
			const made = build(...ask);
			made.catch(() => {});
			return new Promise<void>((go) => row.push({ made, go })).then(() => made);
		};
	}
	return async () => {
		const next = row.shift();
		await next?.made.catch(() => {});
		next?.go();
	};
}

const air = airFor('summer', 'clear', 10, sunAt(DAY.summer, 10));
const breath = () => new Promise<void>((done) => setTimeout(done));

/** Opens it at a place, with the houses and the landmarks alone. */
export async function townAt(renderer: WebGLRenderer, begins: { x: number; z: number }) {
	const all = onDisk();
	const { houses, stone } = all.tiles!;
	const files = { ...all, lake: undefined, rung: 'pocket' as const };
	files.tiles = { houses, stone: { landmarks: stone!.landmarks! } };
	const comes = coming(files);
	const { left, small } = split(PARTS, begins, files.rung, comes);
	const baked = await readMap(files);
	const { meta, arrays } = await load<HeightMeta>(files.terrain);
	const height = landOf(heightField(meta, arrays.cm as Int16Array), true);
	makeRoom(baked, false, left, comes);
	const walls = new Walls(readOutlines(baked.buildings.arrays));
	const [scene, camera] = [new Scene(), new PerspectiveCamera(42, 402 / 714, 0.3, 9000)];
	const arrival = new Arrival(new Ahead(renderer, scene, camera, new Scene()));
	const standing = new Standing(scene, arrival);
	const kit = { baked, height, walls, renderer, scene, left, small, comes } as unknown as Kit;
	// What stands for nobody yet: whoever is asked for a place that streams finds none near.
	const parts = PARTS.filter(({ name }) => name === 'landmarks');
	const pipeline = { leave: () => {} } as unknown as Pipeline;
	const into = { arrival, standing, pipeline, kit, air };
	const {
		stream,
		houses: blocks,
		grown
	} = (await openStream(kit, files, parts, into, {
		shades: []
	}))!;
	const landmarks = grown.parts.find(({ object }) => object.name === 'landmarks') as Landmarks;
	for (const it of [blocks, ...grown.parts]) standing.join(it);
	const answered = slowly([blocks.part, landmarks.part]);
	standing.show(['blocks', 'facades'], {});
	// Only the landmarks' own: the railings of a bridge are not what is asked for here.
	const named = bodiesOf({ height, list: walls.list, baked }, false, kit.left);
	const bodies = named.filter(({ of }) => of === 'landmarks' || of === 'houses');
	const space = new Space(height, walls.list, undefined, bodies);
	follow(standing, standing.parts as Offers[], space);
	let time = 0;
	/** One picture from somewhere, `dt` seconds after the last one. */
	const look = async (x: number, z: number, above = 1.7, dt = 1 / 30) => {
		camera.position.set(x, height(x, z) + above, z);
		camera.updateMatrixWorld();
		const plain = { camera, look: camera.position, above, air, quality: 'low' } as const;
		const frame: Frame = { ...plain, dt, time: (time += dt), sun: sunAt(DAY.summer, 10) };
		stream.update(frame);
		for (const part of standing.parts) part.update(frame);
		await answered();
		await breath();
	};
	/** Stands there until all has come that belongs there. `each` is told of every picture. */
	const rests = async (x: number, z: number, each = () => {}, above?: number) => {
		for (let k = 0; k < 6000; k++) {
			await look(x, z, above);
			each();
			if (k > 3 && stream.settled && !stream.keeper.busy && !blocks.indoors.waiting) return;
		}
		throw new Error(`nothing came to rest at ${x}, ${z}`);
	};
	return { stream, houses: blocks, landmarks, scene, space, height, walls, look, rests };
}
export type Town = Awaited<ReturnType<typeof townAt>>;

/** Whether something is to be seen, with all that it hangs on. */
export function seen(object: Object3D | null | undefined): boolean {
	for (let it = object; it; it = it.parent) if (!it.visible) return false;
	return !!object;
}
