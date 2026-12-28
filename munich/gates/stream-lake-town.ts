// A town on a card of paper that has nothing but what a phone's city has wherever one is, and the
// pieces of the lake, the walks and the wave that come and go: the gates go there and away again,
// weigh what came and look for what stayed.
import {
	BoxGeometry,
	HalfFloatType,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	PerspectiveCamera,
	Scene,
	WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { heightField, type HeightMeta } from '../city/height';
import { readOutlines, Walls } from '../city/outlines';
import { load } from '../city/pack';
import { airFor } from '../engine/air';
import { masonry } from '../engine/landmarks/material';
import { loadPhotos, photos } from '../engine/materials';
import { brought, follow } from '../engine/move/comings';
import { Space } from '../engine/move/space';
import { landOf, layGround, openNorth, readMap, shadesOf } from '../engine/opening';
import type { Frame, Part } from '../engine/part';
import type { Kit } from '../engine/parts';
import { bare, buildMeadow, type Meadow } from '../engine/meadow';
import { buildPeople } from '../engine/people';
import { buildPlants } from '../engine/plants';
import { plants } from '../engine/plants/shade';
import { Ahead } from '../engine/render/ahead';
import { Arrival } from '../engine/render/arrival';
import { carry, lighten } from '../engine/render/carry';
import type { Pass } from '../engine/render/pipeline';
import { made, type Work } from '../engine/render/queue';
import { slim } from '../engine/render/slim';
import { Light } from '../engine/sky/light';
import { bodiesOfPart, type PartName } from '../engine/solid/register';
import { Standing } from '../engine/standing';
import { Stream } from '../engine/stream';
import { Owned } from '../engine/stream/owned';
import type { Parcel } from '../engine/parcel';
import { ParcelSite } from '../engine/stream/parcel';
import { DAY, sunAt } from '../engine/sun';
import { share } from '../engine/surface';
import type { World } from '../film/types';
import { type Book, keepBook } from '../film/weight/card';
import { onDisk } from '../film/weight/count';
import { paperCanvas, paperPage } from '../film/weight/paper';

export const [NOON, EVENING]: World[] = [
	{ hour: 14, season: 'summer', weather: 'clear' },
	{ hour: 20.5, season: 'summer', weather: 'clear' }
];
/** Where nothing of what streams is near. */
export const AWAY = [-2300, -1500] as const;
export type Spot = readonly [number, number];
type Look = { world?: World; seconds?: number; only?: number; above?: number };

/** Milliseconds this thread has worked: others on the same machine do not count. */
const worked = (): number => {
	const { user, system } = (
		process as never as Record<'threadCpuUsage', typeof process.cpuUsage>
	).threadCpuUsage();
	return (user + system) / 1000;
};
export const arrays = (): number => {
	Bun.gc(true);
	return process.memoryUsage().external;
};
/** The same once everything has had its turn that throws something away a moment later. */
export const calm = async (): Promise<number> => {
	for (let k = 0; k < 3; k++) {
		arrays();
		await Bun.sleep(3);
	}
	return arrays();
};

/** Bytes of all lists of numbers that somebody still holds, counted one by one. It takes some seconds.
 * The page's own sum counts everything it has compiled as well, and goes to and fro by megabytes. */
export const lists = (): number => {
	Bun.gc(true);
	const { nodes, nodeClassNames } = Bun.generateHeapSnapshot();
	let sum = 0;
	for (let i = 0; i < nodes.length; i += 4)
		if (/^(Big)?(Uint|Int|Float).*Array$|^ArrayBuffer$/.test(nodeClassNames[nodes[i + 2]!]!))
			sum += nodes[i + 1]!;
	return sum;
};

export type Page = {
	kit: Kit;
	book: Book;
	town: Scene;
	/** The city's own, on which nothing grows here. */
	meadow: Meadow;
	held(): number;
	close(): void;
};
/** A phone's page with its card: the surfaces of everything, the stone of all that is moulded, its
 * people with the table of all bodies and clothes, its trees. No place brings those or takes them. */
export async function openPage({ trees = true, walk = false } = {}): Promise<Page> {
	const back = paperPage();
	lighten(true, 'pocket');
	const canvas = paperCanvas(402, 714);
	const book = keepBook(canvas.getContext('webgl2')!);
	const renderer = new WebGLRenderer({ canvas });
	const files = onDisk();
	const baked = await readMap(files);
	const { meta, arrays } = await load<HeightMeta>(files.terrain);
	const height = landOf(heightField(meta, arrays.cm as Int16Array), true);
	const outlines = readOutlines(baked.buildings.arrays);
	const walls = new Walls(outlines);
	const small = { rung: 'pocket', x: 0, z: 40 } as const;
	const left = new Set<PartName>(['gateways and yards']);
	const comes = new Set<PartName>(['lake and Seehaus']);
	const kit = { baked, height, walls, renderer, small, left, comes } as unknown as Kit;
	kit.pass = () => () => {};
	const shades = shadesOf(baked);
	if (walk) {
		made(openNorth({ ...kit, small: undefined }, outlines, shades));
		made(layGround(baked, height, shades, small));
	}
	await loadPhotos(renderer);
	for (const { value } of [photos.uPhoto, photos.uRelief, photos.uDepth])
		renderer.initTexture(value);
	const meadow = buildMeadow({ green: (_x, _z, out) => bare(out), height });
	const land = new Mesh(new BoxGeometry(), meadow.onGreen(new MeshStandardMaterial()));
	const stone = new Mesh(new BoxGeometry(), masonry(renderer).material);
	const always: Object3D[] = [land, stone, buildPeople(kit).object];
	if (trees) always.push(((await buildPlants(kit)) as Part).object);
	// The page halves its pictures as it opens; without that the first visit seems to give some back.
	if (trees) made(slim(plants.uLeaves.value!, carry.side));
	const town = new Scene().add(...always);
	town.traverse((it) => void (it.frustumCulled = false));
	renderer.render(town, new PerspectiveCamera());
	const held = () => Object.values(book.held()).reduce((a, b) => a + b, 0);
	const close = () => {
		lighten(false);
		back();
	};
	return { kit, book, town, meadow, held, close };
}

/** Milliseconds of every piece of work, by whose it was: what is built, and what is told of a frame. */
export type Spent = { what: string; ms: number }[];
const timed = (what: string, work: Work, spent: Spent): Work => {
	let n = 0;
	return {
		next: () => {
			const from = worked();
			const step = work.next();
			spent.push({ what: `${what} ${n++}`, ms: worked() - from });
			return step;
		}
	};
};

/** A city that has nothing but these pieces. */
export class Town {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(42, 402 / 714, 0.3, 9000);
	/** The city draws its picture aside, too: for the screen every shader would be another one. */
	private readonly aside = new WebGLRenderTarget(4, 4, { type: HalfFloatType });
	readonly passes = new Set<Pass>();
	/** The places in whose stead no plain houses stand now. */
	readonly stood = new Set<string>();
	readonly spent: Spent = [];
	readonly stream: Stream;
	readonly standing: Standing;
	readonly space: Space;
	private readonly arrival: Arrival;
	private readonly light: Light;
	time = 1200;

	constructor(
		private readonly page: Page,
		readonly list: readonly Parcel[]
	) {
		const { kit } = page;
		const { scene, passes, stood } = this;
		this.light = new Light(scene);
		this.arrival = new Arrival(new Ahead(kit.renderer, scene, this.camera, new Scene()));
		const { road } = this.arrival;
		const standing = new Standing(scene, this.arrival);
		this.standing = standing;
		standing.show(['map', 'facades', 'trees', 'traffic', 'people'], {});
		this.space = new Space(kit.height, kit.walls.list, undefined, []);
		follow(standing, [], this.space);
		const stream = new Stream(kit.renderer);
		this.stream = stream;
		const owned = new Owned();
		const leave = (it: Pass) => {
			passes.delete(it);
			it.dispose();
		};
		const pass = (it: Pass) => {
			passes.add(it);
			return () => leave(it);
		};
		for (const it of list)
			stream.add(
				new ParcelSite(this.watched(it), { ...kit, scene, pass } as Kit, {
					road: {
						turn: (work) => road.turn(timed(`builds ${it.name}`, work, this.spent)),
						ready: road.ready
					},
					owned,
					frame: () => stream.frame,
					come: (part) => standing.come(part),
					go: (part) => standing.go(part),
					leave,
					replace(name, there, only) {
						const what = name + (only ?? '');
						if (there) stood.add(what);
						else stood.delete(what);
					},
					meadow: () => page.meadow,
					bodies: (name) => brought(bodiesOfPart(name, { ...kit, list: kit.walls.list }))
				})
			);
	}

	/** The same piece, with a clock on whatever it does when it is told of a frame. The first time is
	 * before anybody sees it. */
	private watched(it: Parcel): Parcel {
		const { spent } = this;
		return {
			...it,
			*build(kit) {
				const part = yield* it.build(kit);
				const own = part.update;
				part.update = (frame) => {
					const from = worked();
					own.call(part, frame);
					spent.push({ what: `moves ${it.name}`, ms: worked() - from });
				};
				return part;
			}
		};
	}

	/** One picture from where the camera is. */
	async picture(world = NOON, above = 1.7, dt = 1 / 30): Promise<Frame> {
		const { camera, stream, standing, arrival, light, page } = this;
		const sun = sunAt(DAY[world.season], world.hour);
		const air = airFor(world.season, world.weather, world.hour, sun);
		light.set(air);
		const plain = { camera, look: camera.position, above, air, sun, quality: 'low' } as const;
		this.time += dt;
		const frame: Frame = { ...plain, dt, time: this.time };
		stream.update(frame);
		standing.look(frame);
		standing.rest(false);
		share(frame);
		this.space.season(world.season);
		page.meadow.update(frame);
		for (const part of standing.parts) part.update(frame);
		arrival.queue.work(4);
		page.kit.renderer.setRenderTarget(this.aside);
		page.kit.renderer.render(this.scene, camera);
		await new Promise((done) => setTimeout(done));
		return frame;
	}

	/** Looks from one place, until all has come that belongs there; or only for so many pictures. */
	async looks([x, z]: Spot, look: Look = {}): Promise<void> {
		const { world = NOON, seconds = 0, only = Infinity, above = 1.7 } = look;
		const { camera, stream } = this;
		camera.position.set(x, this.space.height(x, z) + above, z);
		camera.updateMatrixWorld();
		for (let k = 0; k < 9000; k++) {
			if (k >= only) return;
			await this.picture(world, above);
			if (k > seconds * 30 && stream.settled && !stream.keeper.busy) return;
		}
		throw new Error('it never came to rest');
	}

	/** Names of what stands now. */
	get there(): string[] {
		return this.standing.parts.map(({ object }) => object.name).sort();
	}
	state(): number[] {
		return [this.scene.children.length, this.space.rooms.length, this.passes.size, this.stood.size];
	}
	dispose(): void {
		this.page.kit.renderer.setRenderTarget(null);
		this.aside.dispose();
		this.stream.dispose();
	}
}
