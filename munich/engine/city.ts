// Loads the baked city and draws it. The film, the free camera and the capture tool all drive this
// one object, so what a clip shows is what a visitor sees.
import {
	ACESFilmicToneMapping,
	Color,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer,
	type Object3D
} from 'three';
import { heightField, type HeightMeta } from '../city/height';
import { readOutlines, Walls } from '../city/outlines';
import { load } from '../city/pack';
import type { Layer, Mix, World } from '../film/types';
import type { Lamp, Picture } from '../versions/version';
import { airFor, easeAir } from './air';
import type { Pose } from '../film/path';
import { apart } from './eisbach/seam';
import { dugOut } from './guest/swim/bed';
import { hackerLand } from './hacker/seam';
import { stuffOf } from './isar/north/furniture';
import { openWalk, walkOf } from './isar/north/opened';
import { lakePart } from './lake';
import { BOX, lakeAt } from './lake/place';
import { inLake, seam, treesHere } from './lake/seam';
import { Light } from './sky/light';
import type { Meadow } from './meadow';
import type { Shade } from './meadow/city';
import { Mixer, wanted } from './mixer';
import { fetchMap, landOf, layGround, type MapFiles, plainHouses, shadesOf } from './opening';
import { inTurn, type Kit, type Listed, outOfSight, PARTS, type Place } from './parts';
import { Arrival } from './render/arrival';
import { lighten } from './render/carry';
import { settle } from './render/once';
import { Pipeline } from './render/pipeline';
import { Still } from './render/still';
import { Rooms } from './rooms';
import { type Addresses, beside, Shelf } from './rooms/shelf';
import { OpenWalls } from './rooms/walls';
import { type Air, type Frame, type Part, type Quality, tell } from './part';
import { DAY, sunAt } from './sun';
import { share } from './surface';
import { Under } from './under';
import { readWays } from './under/data';
import { buildWater } from './water';

export type Files = MapFiles & {
	terrain: string;
	/** The Kleinhesseloher See; the city stands without it too, and without rivers and streams. */
	lake?: string;
	/** Addresses of the kept versions' map data, by name. */
	kept?: Record<string, string>;
	/** Addresses of the rooms' files; each is fetched when one comes near its door. */
	rooms?: Addresses;
	/** The stations under the ring and, by the name of each floor, the files of their light. */
	under?: string;
	stations?: Addresses;
	/** Layers nobody will look at in this city; their parts are not even built. */
	unseen?: readonly Layer[];
	/** For a machine with little memory: the same city out of smaller pictures (render/carry.ts). */
	light?: boolean;
};
export type Stats = { calls: number; triangles: number; geometries: number; textures: number };
type Tell = (part: string) => void;

/** Lets the browser draw once, so that a line saying what is being built can be read. */
const breath = () => new Promise<void>((done) => setTimeout(done));

export class City {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(42, 16 / 9, 0.3, 9000);
	readonly renderer: WebGLRenderer;
	readonly light: Light;
	readonly pipeline: Pipeline;
	/** Shows new parts to somebody who is looking on already, each when it is ready. */
	readonly arrival: Arrival;
	/** The ground, or the floor of an open room for whoever is no higher than `over` its vault. */
	height: (x: number, z: number, over?: number) => number = () => 0;
	walls?: Walls;
	quality: Quality = 'high';
	/** What the parts were built from: whoever moves through the city finds its map here. */
	kit?: Kit;
	air: Air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	private parts: Part[] = [];
	private mixer?: Mixer;
	private rooms?: Rooms;
	private under?: Under;
	private layers: readonly Layer[] = [];
	private mix: Mix = {};
	private own: Object3D[] = [];
	private lamp: Lamp;
	private picture: Picture;
	private shape: [number, number, number] = [4, 4, 1];
	private look = new Vector3();
	private crowns: Shade[] = [];
	private meadow?: Meadow;
	/** Kept when the whole city stands, and parts that are built but not to be seen yet. */
	private whole?: Promise<void>;
	private coming: Promise<void>[] = [];
	/** Parts that stand in one place, and whether the eye is too far away for them right now. */
	private homes = new Map<Object3D, { at: Place; far: boolean }>();

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({
			canvas,
			antialias: false,
			powerPreference: 'high-performance'
		});
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.scene.background = new Color(0x9fb4c8);
		this.light = new Light(this.scene);
		this.own = [...this.scene.children];
		new Still(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
		this.arrival = new Arrival(this.pipeline.ahead);
		this.lamp = this.light;
		this.picture = this.pipeline;
	}

	/**
	 * Builds the city; it stands when the promise is kept. Whoever wants to see it grow gives `seen`:
	 * it is called as soon as there is a sky, draws a frame and goes on drawing. Ground and skyline
	 * come into that picture first, then what is near the eye, then the rest.
	 */
	open(files: Files, progress: Tell = () => {}, seen?: () => void): Promise<void> {
		lighten(!!files.light);
		this.whole = this.build(files, progress, seen).finally(() => this.arrival.end());
		return this.whole;
	}

	private async build(files: Files, progress: Tell, seen?: () => void): Promise<void> {
		const { scene, camera, renderer, arrival } = this;
		const asked = fetchMap(files, !!files.lake);
		// Whoever waits for the map below hears of a failure; until then nobody has to.
		asked.catch(() => {});
		progress('terrain');
		const terrain = await load<HeightMeta>(files.terrain);
		const plain = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
		const height = landOf(plain, !!files.lake);
		this.height = hackerLand(height);
		const stage = { scene, camera, renderer, height: () => this.height };
		this.mixer = new Mixer(stage, files.kept ?? {}, this.own);
		// The sky asks for nothing of the map; everybody else is built when the map is here.
		const kit = { height, scene, renderer, pass: (p) => this.pipeline.join(p) } as Kit;
		const parts = PARTS.filter(({ layer }) => !files.unseen?.includes(layer));
		const skies: Part[] = [];
		for (const it of parts)
			if (it.layer === 'weather') skies.push(await this.make(it, kit, progress));
		if (seen) {
			arrival.begin();
			seen();
		}
		// Rain and snow hang in the sky already, unseen until the weather turns.
		for (const { object } of skies) this.coming.push(arrival.ready(object));
		const steps = seen && this.pipeline.ready();
		progress('streets and squares');
		const baked = await asked;
		const outlines = readOutlines(baked.buildings.arrays);
		this.walls = new Walls(outlines);
		this.kit = Object.assign(kit, { baked, walls: this.walls, modules: files.modules });
		this.crowns = shadesOf(baked);
		await arrival.turn(() => openWalk(height, baked, outlines, this.crowns));
		await arrival.turn(() => stuffOf(walkOf(height)!, baked)); // Solid before anybody comes near.
		const { map, meadow } = await arrival.turn(() => layGround(baked, height, this.crowns));
		this.meadow = meadow;
		const ground = [this.add('map', map), this.join(meadow)];
		progress('houses');
		const houses = await arrival.turn(() => plainHouses(baked, outlines, !!files.lake, height));
		await arrival.show([...ground, this.add('blocks', houses)]);
		const next = parts.filter((it) => it.layer !== 'weather');
		await this.raise(seen ? inTurn(next, camera.position) : next, kit, progress);
		await this.flood(files, kit, progress);
		await this.furnish(files, outlines);
		if (files.under) await this.dig(files.under, files.stations ?? {}, height);
		await Promise.all([steps, ...this.coming]);
		delete baked.ground.arrays.field; // It lies on the card, and every lawn has read it.
	}

	/** Everything on the list. Faces, landmarks and bridges show together, or a tower whose plain
	 * body rests already would be missing until its model comes. */
	private async raise(list: readonly Listed[], kit: Kit, progress: Tell): Promise<void> {
		const { arrival, coming } = this;
		const stone: Part[] = [];
		let left = list.filter(({ layer }) => layer === 'facades').length;
		for (const it of list) {
			const part = await this.make(it, kit, progress);
			if (it.layer !== 'facades') coming.push(arrival.show([part]));
			else if (stone.push(part) && !--left) coming.push(arrival.show(stone));
		}
	}

	private async make({ name, layer, build, at }: Listed, kit: Kit, progress: Tell): Promise<Part> {
		progress(name);
		await breath();
		const part = await this.arrival.turn(() => build(kit));
		// A part with a lawn of its own gets the meadow's blades on it.
		if ('turf' in part) this.meadow?.onGreen(part.turf as never, '1.0');
		// Stone stays as it is; trees change their dress and people walk.
		if (layer === 'facades') settle(part.object);
		if (at) this.homes.set(part.object, { at, far: false });
		return this.join(part);
	}

	/** Lets the water in: rivers and streams, and the lake with everything that lives on it. */
	private async flood(files: Files, kit: Kit, progress: Tell): Promise<void> {
		const { scene, renderer, arrival, coming } = this;
		const { height, pass, baked } = kit;
		if (baked.water) {
			progress('rivers');
			// The lake answers for its own water; to swim or row nobody has to know whose it is.
			const guests = [apart, ...(files.lake ? [{ holds: inLake, waterAt: lakeAt }] : [])];
			const site = { scene, height, pass, baked: { water: baked.water }, guests };
			coming.push(arrival.show([this.join(await arrival.turn(() => buildWater(site)))]));
		}
		if (files.lake) {
			progress('the lake');
			const lake = await lakePart({ scene, renderer, height, pass, inCity: true }, files.lake);
			// The city's own ground makes room for the lake in the frame that shows it.
			coming.push(arrival.show([this.join(lake)]).then(() => void (seam.uLakeThere.value = 1)));
			const at = [(BOX.minX + BOX.maxX) / 2, (BOX.minZ + BOX.maxZ) / 2] as const;
			this.homes.set(lake.object, { at, far: false });
		}
		const trees = [...this.crowns, ...(files.lake ? treesHere() : [])];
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
		object.visible = !this.layers.length || this.layers.includes('rooms');
		this.scene.add(object);
	}

	private add(layer: Layer, object: Object3D): Part {
		settle(object);
		return this.join({ layer, object, update: () => {}, dispose: () => {} });
	}

	/** Adds a part to the city; it is told about every frame from now on. */
	join<P extends Part>(part: P): P {
		this.parts.push(part);
		this.arrival.hide(part.object);
		this.scene.add(part.object);
		return part;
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
		this.layers = layers;
		this.mix = mix;
		for (const inside of [this.rooms, this.under])
			if (inside) inside.object.visible = layers.includes('rooms');
		this.rest(false);
		this.mixer?.show(layers, mix);
		this.lamp = this.mixer?.lamp(mix) ?? this.light;
		const picture = this.mixer?.picture(mix) ?? this.pipeline;
		if (picture !== this.picture) {
			this.picture = picture;
			picture.size(...this.shape);
		}
	}

	/** Inside a room the city rests, all but the sky: its light still falls through the windows.
	 * A cut shows whatever stands, ready or not. */
	private rest(quiet: boolean, cut = false): void {
		const { layers, mix, arrival } = this;
		for (const { layer, object } of this.parts) {
			const asked = layers.includes(layer) && !wanted(mix, layer);
			const stands = asked && (!quiet || layer === 'weather') && (cut || !arrival.hides(object));
			// The map of heights still counts what is only far away (render/heights.ts).
			object.userData.far = stands && !!this.homes.get(object)?.far;
			object.visible = stands && !object.userData.far;
		}
	}

	/** Draws only between two shares of the screen's width, for a wipe; without them, all of it. */
	clip(from = 0, to = 1): void {
		const [width, height] = this.shape;
		const x = Math.round(width * from);
		this.renderer.setScissorTest(from > 0 || to < 1);
		this.renderer.setScissor(x, 0, Math.round(width * to) - x, height);
	}

	size(width: number, height: number, ratio = 1): void {
		this.shape = [width, height, ratio];
		this.picture.size(width, height, ratio);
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
		for (const home of this.homes.values())
			home.far = outOfSight(home.at, this.camera.position, frame.above, home.far && !!dt);
		const { rooms } = this;
		rooms?.look(this.camera, dt);
		const under = this.under?.object.visible ? this.under : undefined;
		under?.look(this.camera, dt, time, this.air.hour);
		const quiet = !!rooms?.quiet || !!under?.quiet;
		this.rest(quiet, !dt);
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
		this.arrival.step(frame);
		if (!quiet && !this.arrival.watched) this.pipeline.tidy(time);
		return drawn;
	}
}
