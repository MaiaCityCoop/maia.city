// A town on a card of paper that has nothing but places that stream: the gates of the places
// (stream-<place>.test.ts) go there and away again, weigh what came, and look for what stayed.
import { BoxGeometry, Mesh, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { heightField, type HeightMeta } from '../city/height';
import { readOutlines, Walls } from '../city/outlines';
import { load } from '../city/pack';
import { airFor } from '../engine/air';
import { railBed } from '../engine/giesing/rails';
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
import type { Work } from '../engine/render/queue';
import { bodiesOfPart, type PartName } from '../engine/solid/register';
import { Standing } from '../engine/standing';
import { Afar } from '../engine/afar';
import { Stream } from '../engine/stream';
import { plus, type Weight } from '../engine/stream/contract';
import { coming } from '../engine/stream/budget';
import { type Limits, LIMITS, OFTEN } from '../engine/stream/keeper';
import { Owned } from '../engine/stream/owned';
import { Site } from '../engine/stream/sites';
import { DAY, sunAt } from '../engine/sun';
import type { Addresses } from '../modules/play';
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
type Look = { world?: World; seconds?: number; only?: number; above?: number };
export type Spot = readonly [number, number];

/** Milliseconds this thread has worked: seven others on the same machine do not count. */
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
/** What is really held: the least of several counts, each after everything has had its turn that throws
 * something away a moment later. Rubbish that still lies about only ever adds to a count. */
export const calm = async (): Promise<number> => {
	let least = arrays();
	for (let k = 0; k < 4; k++) {
		await Bun.sleep(3);
		least = Math.min(least, arrays());
	}
	return least;
};

/** A phone's page with its card, and what a city has wherever one is: the surfaces of everything, the
 * stone of all that is moulded, its people and the table of all bodies and clothes. No place brings
 * those or takes them away. */
export type Page = { kit: Kit; book: Book; held(): number; close(): void };
export async function openPage(): Promise<Page> {
	const back = paperPage();
	lighten(true, 'pocket');
	const canvas = paperCanvas(402, 714);
	const book = keepBook(canvas.getContext('webgl2')!);
	const renderer = new WebGLRenderer({ canvas });
	const files = onDisk();
	const map = await readMap(files);
	// As much of the ground as a phone keeps for them (engine/stream/open.ts).
	const baked = { ...map, ground: railBed(map) };
	const { meta, arrays } = await load<HeightMeta>(files.terrain);
	const height = landOf(heightField(meta, arrays.cm as Int16Array), false);
	const walls = new Walls(readOutlines(baked.buildings.arrays));
	const kit = { baked, height, walls, renderer } as unknown as Kit;
	await loadPhotos(renderer);
	for (const { value } of [photos.uPhoto, photos.uRelief, photos.uDepth])
		renderer.initTexture(value);
	const stone = new Mesh(new BoxGeometry(), masonry(renderer).material);
	const small = { rung: 'pocket', x: 0, z: 40 } as const;
	const left = new Set<PartName>(['gateways and yards']);
	const people = buildPeople({ ...kit, small, left, pass: () => () => {} });
	people.object.traverse((it) => void (it.frustumCulled = false));
	renderer.render(new Scene().add(stone, people.object), new PerspectiveCamera());
	const held = () => Object.values(book.held()).reduce((a, b) => a + b, 0);
	const close = () => {
		lighten(false);
		back();
	};
	return { kit, book, held, close };
}

/** Milliseconds of every piece of work, by whose it was: what is built, and what is told of a frame. */
export type Spent = { what: string; ms: number }[];
/** Whoever builds here builds alone, so all that has come since the last one began is the last one's. */
class Now {
	what = '';
	readonly brought = new Map<string, Weight>();
	private last?: Weight;
	/** Milliseconds spent on weighing alone. It throws away all rubbish of the page first, in the first
	 * step of whoever begins, and is no work of theirs. */
	weighed = 0;

	constructor(private readonly weighs: () => Weight) {}

	begins(what: string): void {
		const from = worked();
		const all = this.weighs();
		this.weighed += worked() - from;
		if (this.what && this.last) this.brought.set(this.what, plus(all, this.last, -1));
		[this.what, this.last] = [what, all];
	}
}
const timed = (now: Now, work: Work, spent: Spent): Work => {
	let n = 0;
	return {
		next: () => {
			const [from, weighed] = [worked(), now.weighed];
			const step = work.next();
			const ms = worked() - from - (now.weighed - weighed);
			spent.push({ what: `builds ${now.what} ${n++}`, ms });
			return step;
		}
	};
};
/** The same place, which says whose work begins: its own, or that of one of its pieces. */
const named = (it: Listed, now: Now): Listed => {
	const says =
		<A extends unknown[], T>(what: string, build: (...from: A) => T) =>
		(...from: A): T => {
			now.begins(what);
			return build(...from);
		};
	const pieces = it.pieces?.map((own) => ({ ...own, build: says(own.name, own.build) }));
	return { ...it, build: says(it.name, it.build), pieces };
};

/** Another lid is for whoever weighs what has no line in the table yet; `afar` are the files of the
 * games for what stands for good. */
type Options = Partial<Limits> & { afar?: Addresses | true; asks?: Kit['asks'] };

/** A city that has nothing but the places that stream. */
export class Town {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(42, 402 / 714, 0.3, 9000);
	readonly passes = new Set<Pass>();
	/** The places in whose stead no plain houses stand now. */
	readonly stood = new Set<string>();
	readonly spent: Spent = [];
	readonly stream: Stream;
	readonly standing: Standing;
	readonly space: Space;
	readonly sites: Site[] = [];
	private readonly arrival: Arrival;
	/** What is being built, and what each of them has brought so far. */
	private readonly now: Now;
	/** What stands for good for all of them (engine/afar), if somebody asked for it. */
	readonly afar?: Afar;
	time = 1200;

	constructor(page: Page, list: readonly Listed[], { afar, asks, ...lid }: Options = {}) {
		const { kit } = page;
		const { scene, passes, stood } = this;
		this.now = new Now(() => ({ card: page.held(), page: arrays() }));
		const ahead = new Ahead(kit.renderer, scene, this.camera, new Scene());
		const arrival = new Arrival(ahead);
		this.arrival = arrival;
		const { road } = arrival;
		const standing = new Standing(scene, arrival);
		this.standing = standing;
		standing.show(['facades', 'traffic', 'people'], {});
		this.space = new Space(kit.height, kit.walls.list, undefined, []);
		follow(standing, [], this.space);
		const stream = new Stream(kit.renderer, undefined, { ...LIMITS, ...lid });
		this.stream = stream;
		const owned = new Owned();
		const comes = coming({ rung: 'pocket', tiles: {} });
		const pass = (it: Pass) => {
			passes.add(it);
			return () => {
				passes.delete(it);
				it.dispose();
			};
		};
		const own = { ...kit, scene, comes, pass, asks };
		if (afar) {
			this.afar = standing.join(new Afar({ ...own, modules: afar === true ? undefined : afar }));
			this.space.enter(this.afar.indoors);
		}
		for (const it of list) {
			const site = new Site(named(it, this.now), own, {
				road: {
					turn: (work) => road.turn(timed(this.now, work, this.spent)),
					ready: road.ready
				},
				owned,
				frame: () => stream.frame,
				come: (part) => standing.come(part),
				go: (part) => standing.go(part),
				leave: (it) => {
					passes.delete(it);
					it.dispose();
				},
				replace: (name, there) => {
					if (there) stood.add(name);
					else stood.delete(name);
					this.afar?.replace(name, there);
				},
				bodies: (name) => brought(bodiesOfPart(name, { ...kit, list: kit.walls.list }))
			});
			this.sites.push(site);
			stream.add(site);
		}
	}

	/** What each of those that have come since the last question has brought. */
	weights(): [string, Weight][] {
		this.now.begins('');
		const all = [...this.now.brought];
		this.now.brought.clear();
		return all;
	}

	/** One picture from where the camera is. */
	async picture(world = NOON, above = 1.7, dt = 1 / 30): Promise<void> {
		const { camera, stream, standing, arrival, spent } = this;
		const sun = sunAt(DAY[world.season], world.hour);
		const air = airFor(world.season, world.weather, world.hour, sun);
		const plain = { camera, look: camera.position, above, air, sun, quality: 'low' } as const;
		this.time += dt;
		const frame: Frame = { ...plain, dt, time: this.time };
		stream.update(frame);
		standing.look(frame);
		standing.rest(false);
		this.space.season(world.season);
		for (const part of standing.parts) {
			const from = worked();
			part.update(frame);
			spent.push({ what: `moves ${part.object.name}`, ms: worked() - from });
		}
		arrival.queue.work(4);
		(stream.sender as never as { renderer: WebGLRenderer }).renderer.render(this.scene, camera);
		await new Promise((done) => setTimeout(done));
	}

	/** Looks from one place, until all has come that belongs there; or only for so many pictures. */
	async looks([x, z]: Spot, look: Look = {}): Promise<void> {
		const { world = NOON, seconds = 0, only = Infinity, above = 1.7 } = look;
		const { camera, stream } = this;
		camera.position.set(x, this.space.height(x, z) + above, z);
		camera.updateMatrixWorld();
		// Whoever stands still is asked again what they want only so often: a new season takes that long.
		const asked = performance.now() + OFTEN + 50;
		for (let k = 0; k < 6000; k++) {
			if (k >= only) return;
			await this.picture(world, above);
			if (k <= seconds * 30 || performance.now() < asked) continue;
			if (stream.settled && !stream.keeper.busy) return;
		}
		throw new Error('it never came to rest');
	}

	/** Goes from one place to another, so many metres a picture, and says how much there was at most. */
	async walks([a, b]: Spot, [x, z]: Spot, by = 4, above = 1.7, world = NOON): Promise<Weight> {
		const steps = Math.ceil(Math.hypot(x - a, z - b) / by);
		const most = { card: 0, page: 0 };
		for (let k = 0; k <= steps; k++) {
			const [p, q] = [a + ((x - a) * k) / steps, b + ((z - b) * k) / steps];
			this.camera.position.set(p, this.space.height(p, q) + above, q);
			this.camera.updateMatrixWorld();
			await this.picture(world, above);
			const { taken } = this.stream.keeper;
			[most.card, most.page] = [Math.max(most.card, taken.card), Math.max(most.page, taken.page)];
		}
		return most;
	}

	/** The longest pieces of work so far. */
	longest(many = 5): Spent {
		return [...this.spent].sort((a, b) => b.ms - a.ms).slice(0, many);
	}
}

export const listed = (name: PartName): Listed => PARTS.find((it) => it.name === name)!;
/** A few steps beside a place, or beside the first of its places. */
export const spotOf = ({ at, along }: Listed): Spot => {
	const [x, z] = at ?? along![0]!;
	return [x + 12, z + 9];
};
