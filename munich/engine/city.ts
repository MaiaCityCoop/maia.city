// Loads the baked city and draws it. The film, the free camera and the capture tool all drive this
// one object, so what a clip shows is what a visitor sees.
import type { Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { heightField } from '../city/height';
import { readOutlines, Walls } from '../city/outlines';
import { load } from '../city/pack';
import type { Layer, Mix, World } from '../film/types';
import type { Lamp, Picture } from '../versions/version';
import { airFor, easeAir } from './air';
import type { Pose } from '../film/path';
import { dugOut } from './guest/swim/bed';
import { hackerLand } from './hacker/seam';
import { lakePart } from './lake';
import { BOX } from './lake/place';
import { seam, treesHere } from './lake/seam';
import type { Light } from './sky/light';
import type { Meadow } from './meadow';
import type { Shade } from './meadow/city';
import { Mixer } from './mixer';
import {
	type Files,
	forget,
	guestsOf,
	housesFor,
	landOf,
	layGround,
	makeRoom,
	openNorth,
	readHeights,
	readMap,
	shadesOf
} from './opening';
import { dressed, inTurn, type Kit, type Listed, PARTS } from './parts';
import { LAKE, split, withLake } from './pocket';
import type { Arrival } from './render/arrival';
import { lighten } from './render/carry';
import { settle } from './render/once';
import type { Pipeline } from './render/pipeline';
import { Rooms } from './rooms';
import { type Addresses, beside, Shelf } from './rooms/shelf';
import { OpenWalls } from './rooms/walls';
import type { Member } from './move/offers';
import { type Air, type Frame, type Part, type Quality, tell, type Turn } from './part';
import { type Shape, Stage, type Stats } from './stage';
import type { Standing } from './standing';
import type { Stream } from './stream';
import { coming } from './stream/budget';
import { First } from './stream/early';
import { inLine } from './stream/early/line';
import type { Houses } from './stream/houses';
import { openLand } from './stream/land';
import { openStream } from './stream/open';
import { DAY, sunAt } from './sun';
import type { PartName } from './solid/register';
import { share } from './surface';
import { Under } from './under';
import { readWays } from './under/data';
import { buildWater } from './water';

export type { Files, Stats };
type Tell = (part: string) => void;

/** Lets the browser draw once, so that a line saying what is being built can be read. */
const breath = () => new Promise<void>((done) => setTimeout(done));

export class City {
	readonly scene: Scene;
	readonly camera: PerspectiveCamera;
	readonly renderer: WebGLRenderer;
	readonly light: Light;
	readonly pipeline: Pipeline;
	/** Shows new parts to somebody who is looking on already, each when it is ready. */
	readonly arrival: Arrival;
	/** The ground, or the floor of an open room for whoever is no higher than `over` its vault. */
	height: (x: number, z: number, over?: number) => number = () => 0;
	walls?: Walls;
	quality: Quality;
	/** What the parts were built from: whoever moves through the city finds its map here. */
	kit?: Kit;
	/** The place the page opens at, said by whoever looks on; a small city is built around it. */
	begins?: { x: number; z: number };
	air: Air;
	/** Who stands in it; whoever moves hears of all that comes and goes (move/comings.ts). */
	readonly standing: Standing;
	/** What comes and goes with the eye in a small city, and none of it in any other. */
	stream?: Stream;
	private streamed?: Houses;
	private readonly parts: readonly Part[];
	private mixer?: Mixer;
	private rooms?: Rooms;
	private under?: Under;
	private readonly own: Object3D[];
	private lamp: Lamp;
	private picture: Picture;
	private shape: Shape;
	private readonly look: Vector3;
	/** The picture somebody moves in already: all of this takes its place piece by piece. */
	private readonly first?: First;
	private crowns: Shade[] = [];
	meadow?: Meadow;
	/** Kept when the whole city stands, and parts that are built but not to be seen yet. */
	private whole?: Promise<void>;
	private coming: Promise<void>[] = [];

	/** On a canvas of its own (see Stage), or on the stage where somebody looks at the first picture. */
	constructor(on: HTMLCanvasElement | Stage, gathers = false) {
		const stage = on instanceof Stage ? on : new Stage(on, gathers);
		if (stage instanceof First) this.first = stage;
		const { scene, camera, renderer, light, own, pipeline, arrival, standing, stream } = stage;
		[this.scene, this.camera, this.renderer, this.light] = [scene, camera, renderer, light];
		[this.own, this.arrival, this.stream, this.lamp] = [own, arrival, stream, light];
		[this.pipeline, this.picture, this.standing] = [pipeline, pipeline, standing];
		[this.air, this.look, this.shape] = [stage.air, stage.look, stage.shape];
		[this.height, this.quality, this.parts] = [stage.height, stage.quality, standing.parts];
	}

	/**
	 * Builds the city; it stands when the promise is kept. Whoever wants to see it grow gives `seen`:
	 * it is called as soon as there is a sky, draws a frame and goes on drawing. Ground and skyline
	 * come into that picture first, then what is near the eye, then the rest.
	 */
	open(files: Files, progress: Tell = () => {}, seen?: () => void): Promise<void> {
		lighten(!!files.light, files.rung);
		const whole = this.build(withLake(files, this.begins), progress, seen);
		return (this.whole = whole.finally(() => this.arrival.end()));
	}

	private async build(files: Files, progress: Tell, seen?: () => void): Promise<void> {
		const { scene, camera, renderer, arrival, first } = this;
		const asked = readMap(files, files.rung, first && inLine());
		asked.catch(() => {}); // Whoever waits for the map below hears of a failure soon enough.
		progress('terrain');
		const { meta, cm } = first?.terrain ?? (await readHeights(files.terrain));
		const height = landOf(heightField(meta, cm), !!files.lake || coming(files).has(LAKE.name));
		await openLand(height, files);
		this.height = hackerLand(height);
		const stage = { scene, camera, renderer, height: () => this.height };
		this.mixer = new Mixer(stage, files.kept ?? {}, this.own);
		// The sky asks for nothing of the map; everybody else is built when the map is here.
		const turn: Turn = (work) => arrival.turn(work);
		const kit = { height, scene, renderer, turn, pass: (p) => this.pipeline.join(p) } as Kit;
		const parts = PARTS.filter(({ layer }) => !files.unseen?.includes(layer));
		const skies: Part[] = [];
		for (const it of parts)
			if (it.layer === 'weather' && !first) skies.push(await this.make(it, kit, progress));
		if (seen) {
			arrival.begin();
			seen();
		}
		// Rain and snow hang in the sky already, unseen until the weather turns.
		for (const { object } of skies) this.coming.push(arrival.ready(object));
		const steps = seen && this.pipeline.ready();
		const comes = coming(files);
		const { here, left, small } = split(parts, this.begins ?? this.look, files.rung, comes);
		progress('streets and squares');
		const baked = await asked;
		makeRoom(baked, !!files.lake, left, comes);
		const outlines = readOutlines(baked.buildings.arrays);
		this.walls = new Walls(outlines);
		Object.assign(kit, { baked, walls: this.walls, modules: files.modules, left, small, comes });
		this.kit = kit;
		this.crowns = shadesOf(baked);
		const whole = { ...baked, props: { ...baked.props } };
		await arrival.turn(() => openNorth(kit, outlines, this.crowns));
		const shades = this.crowns;
		const stream = await openStream({ ...kit, baked: whole }, files, parts, this, {
			shades,
			first
		});
		const laid = stream?.ground;
		const own = laid ?? (await arrival.turn(() => layGround(baked, height, shades, small)));
		this.meadow = own.meadow;
		const ground = [this.add('map', own.map), this.join(own.meadow)];
		progress('houses');
		const houses = stream?.houses ?? (await housesFor(kit, outlines, !!files.lake, turn));
		// Somebody who sees the houses with their faces already waits for those of the whole city.
		const plains = first && !stream ? [this.join(houses)] : [];
		const more = [laid, !first && houses, ...(stream?.grown.parts ?? [])].filter((it) => !!it);
		await arrival.show([...ground, ...more.map((it) => this.join(it))]);
		first?.lies(this.height, stream?.risen);
		if (stream) [this.stream, this.streamed] = [stream.stream, stream.houses];
		const next = here.filter((it) => it.layer !== 'weather');
		// On a phone the rivers come first: nothing of the map is heavier, and then it can go.
		if (files.rung) await this.flood(files, kit, progress, stream?.rivers);
		await this.raise((seen ?? first) ? inTurn(next, camera.position) : next, kit, progress, plains);
		if (!files.rung) await this.flood(files, kit, progress);
		if (!files.rung) await this.furnish(files, outlines); // A small one has nothing behind doors.
		await Promise.all([steps, ...this.coming]);
		forget(kit, !!laid);
	}

	/** Everything on the list. Faces, landmarks and bridges show together, or a tower whose plain
	 * body rests already would be missing until its model comes. */
	private async raise(list: readonly Listed[], kit: Kit, progress: Tell, plains: Part[]) {
		const { arrival, coming } = this;
		const stone: Part[] = [...plains];
		const names: PartName[] = [];
		const stands = (some: readonly PartName[]) => {
			// What has a shape of its own takes the place of its plain houses in the frame that shows it.
			if (this.first) for (const name of some) this.streamed?.replace(name, true);
			if (!plains.length || some !== names) return;
			this.first!.stands();
			this.stream = undefined;
		};
		let left = list.filter(({ layer }) => layer === 'facades').length;
		for (const it of list) {
			const part = await this.make(it, kit, progress);
			if (it.layer !== 'facades') coming.push(arrival.show([part]).then(() => stands([it.name])));
			else if (names.push(it.name) && stone.push(part) && !--left)
				coming.push(arrival.show(stone).then(() => stands(names)));
		}
	}

	private async make({ name, layer, build, at }: Listed, kit: Kit, progress: Tell): Promise<Part> {
		progress(name);
		await Promise.all([breath(), dressed(layer)]);
		const part = await this.arrival.turn(() => build(kit));
		// A part with a lawn of its own gets the meadow's blades on it.
		if ('turf' in part) this.meadow?.onGreen(part.turf as never, '1.0');
		// Stone stays as it is; trees change their dress and people walk.
		if (layer === 'facades') settle(part.object);
		return this.standing.join(part, at);
	}

	/** Lets the water in: rivers and streams, and the lake with everything that lives on it. */
	private async flood(files: Files, kit: Kit, progress: Tell, own?: Part): Promise<void> {
		const { scene, renderer, arrival, coming } = this;
		const { height, pass, baked, comes } = kit;
		const { water } = baked;
		const lakeside = !!files.lake || !!comes?.has('lake and Seehaus');
		if (own ?? water) {
			progress('rivers');
			const guests = guestsOf(lakeside, kit);
			const site = { scene, height, pass, baked: { water: water! }, guests };
			coming.push(arrival.show([this.join(own ?? (await arrival.turn(() => buildWater(site))))]));
		}
		if (files.lake) {
			progress('the lake');
			const lake = await lakePart({ scene, renderer, height, pass, inCity: true }, files.lake);
			// The city's own ground makes room for the lake in the frame that shows it.
			const at = [(BOX.minX + BOX.maxX) / 2, (BOX.minZ + BOX.maxZ) / 2] as const;
			const shown = arrival.show([this.standing.join(lake, at)]);
			coming.push(shown.then(() => void (seam.uLakeThere.value = 1)));
		}
		const trees = [...this.crowns, ...(lakeside ? treesHere() : [])];
		await arrival.turn(() => this.pipeline.shade(trees, height));
		this.crowns = [];
	}

	/** Opens the rooms one can walk into: from now on floors and walls know them too. */
	private async furnish(files: Files, outlines: ReturnType<typeof readOutlines>): Promise<void> {
		const near = beside(files.terrain);
		const shelf = new Shelf((name) => files.rooms?.[name] ?? near(name));
		const ground = this.height;
		const rooms = (this.rooms = new Rooms(this.renderer, this.scene, ground, shelf));
		rooms.ahead = async (hall) => {
			await this.pipeline.ahead.compile(hall);
			await this.arrival.queue.add(this.pipeline.ahead.send(hall));
		};
		await this.place(rooms.object);
		this.height = (x, z, over) => rooms.floor(x, z, over) ?? ground(x, z);
		this.walls = new OpenWalls(outlines, rooms);
		// A tool that takes stills cannot wait for a file later, so it gets all of them now.
		if (!files.rooms && !files.unseen?.includes('rooms')) await rooms.ready();
		if (files.under) await this.dig(files.under, files.stations ?? {}, this.kit!.height);
	}

	/** Opens the stations; the light of a floor is fetched when somebody comes near it. */
	private async dig(under: string, light: Addresses, ground: City['height']): Promise<void> {
		const ways = readWays((await load(under)) as never);
		const shelf = new Shelf((name) => light[name]);
		const dug = dugOut(ground, this.parts);
		const stations = () => new Under(this.renderer, this.scene, ways, ground, shelf, dug);
		this.under = await this.arrival.turn(stations);
		this.under.ahead = this.rooms?.ahead;
		await this.place(this.under.object);
	}

	/** Puts something into the scene that decides by itself what is seen of it. */
	private async place(object: Object3D): Promise<void> {
		await this.arrival.ready(object);
		object.visible = this.standing.may('rooms');
		this.scene.add(object);
	}

	private add(layer: Layer, object: Object3D): Part {
		settle(object);
		return this.join({ layer, object, update: () => {}, dispose: () => {} });
	}

	/** Adds a part to the city; it is told about every frame from now on. */
	join<P extends Member>(part: P): P {
		return this.standing.join(part);
	}

	/** Loads the kept versions some mixes name, and the rooms near some eyes, for a film to cut to. */
	async prepare(mixes: Mix[], eyes: readonly Pose['eye'][] = []): Promise<void> {
		if (!this.whole) throw new Error('open the city first');
		await this.whole;
		await Promise.all([
			this.mixer!.prepare(mixes),
			eyes.length ? this.rooms?.ready(eyes.map(([x, , z]) => [x, z] as const)) : undefined
		]);
	}

	/** What stands in the city: layers, each in its newest version or the one the mix names. */
	show(layers: readonly Layer[], mix: Mix = {}): void {
		this.standing.show(layers, mix);
		for (const inside of [this.rooms, this.under])
			if (inside) inside.object.visible = layers.includes('rooms');
		this.mixer?.show(layers, mix);
		this.lamp = this.mixer?.lamp(mix) ?? this.light;
		const picture = this.mixer?.picture(mix) ?? this.pipeline;
		if (picture !== this.picture) {
			this.picture = picture;
			picture.size(...this.shape);
		}
	}

	/** Draws only between two shares of the screen's width, for a wipe; without them, all of it. */
	clip(from = 0, to = 1): void {
		const [width, height] = this.shape;
		const x = Math.round(width * from);
		this.renderer.setScissorTest(from > 0 || to < 1);
		this.renderer.setScissor(x, 0, Math.round(width * to) - x, height);
	}

	/** Pixels drawn for each of the page's, and shown for each, if frames are gathered (Pipeline). */
	size(width: number, height: number, ratio = 1, screen = 0): void {
		this.shape = [width, height, ratio, screen];
		this.picture.size(width, height, ratio, screen);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
	}

	/** The film jumps to a world (`dt` 0); the free city eases towards it. */
	set(world: World, hour: number, dt = 0): void {
		const to = airFor(world.season, world.weather, hour, sunAt(DAY[world.season], hour));
		this.air = dt ? easeAir(this.air, to, dt) : to;
		this.lamp.set(this.air);
		this.renderer.toneMappingExposure = this.lamp.exposure;
	}

	/** Heights in a pose are over the ground or a room's floor, so a shot stays at eye level. */
	aim({ eye, look, fov }: Pose): void {
		const over = ([x, y, z]: Pose['eye']): Pose['eye'] => [x, y + this.height(x, z, y), z];
		this.stand({ eye: over(eye), look: over(look), fov });
	}

	/** Puts the camera at absolute positions. */
	stand({ eye, look, fov }: Pose): void {
		this.camera.position.set(...eye);
		this.look.set(...look);
		if (this.camera.fov !== fov) {
			this.camera.fov = fov;
			this.camera.updateProjectionMatrix();
		}
		this.camera.lookAt(this.look);
		this.lamp.follow(this.camera, this.look);
	}

	draw(time = 0, dt = 0): Stats {
		this.arrival.start();
		const frame: Frame = {
			dt,
			time,
			camera: this.camera,
			look: this.look,
			above: this.camera.position.y - this.height(this.camera.position.x, this.camera.position.z),
			sun: this.lamp.now,
			air: this.air,
			quality: this.quality
		};
		this.stream?.update(frame);
		this.standing.look(frame);
		const { rooms } = this;
		rooms?.look(this.camera, dt);
		const under = this.under?.object.visible ? this.under : undefined;
		under?.look(this.camera, dt, time, this.air.hour);
		const quiet = !!rooms?.quiet || !!under?.quiet;
		this.standing.rest(quiet, !dt);
		share(frame);
		tell(this.parts, frame);
		this.mixer?.update(frame);
		if (rooms) {
			rooms.update(frame, this.light);
			this.renderer.toneMappingExposure = rooms.exposure(this.lamp.exposure, this.air.night);
		}
		under?.update(frame, this.light);
		if (under?.below) this.renderer.toneMappingExposure = under.exposure(this.lamp.exposure);
		const inside = under?.below ? under : rooms;
		this.picture.render(inside?.calm(frame) ?? frame);
		const { memory, render } = this.renderer.info;
		const drawn = { calls: render.calls, triangles: render.triangles, ...memory };
		this.arrival.step(frame, this.stream?.keeper.took);
		if (!quiet && !this.arrival.watched) this.pipeline.tidy(time);
		return drawn;
	}
}
