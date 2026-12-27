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
import { buildBlocks } from './facades/blocks';
import { buildGround } from './ground';
import { lakePart } from './lake';
import { lakeAt, TREES } from './lake/place';
import { inLake, plantsElsewhere, seam, seamed } from './lake/seam';
import { atLake, replaced } from './landmarks/replaced';
import { Light } from './sky/light';
import { buildMeadow } from './meadow';
import { bare, type GreenAt } from './meadow/contract';
import type { Shade } from './meadow/city';
import { wideGreen } from './meadow/wide';
import { Mixer, wanted } from './mixer';
import { type Baked, type Kit, PARTS } from './parts';
import { Pipeline } from './render/pipeline';
import { Rooms } from './rooms';
import { type Addresses, beside, Shelf } from './rooms/shelf';
import { OpenWalls } from './rooms/walls';
import type { Air, Frame, Part, Quality } from './part';
import { DAY, sunAt } from './sun';
import { share } from './surface';
import { buildWater } from './water';

export type Files = Record<'terrain' | keyof Baked, string> & {
	/** Rivers and streams, and the Kleinhesseloher See; the city stands without them too. */
	water?: string;
	lake?: string;
	/** Addresses of the kept versions' map data, by name. */
	kept?: Record<string, string>;
	/** Addresses of the rooms' files; each is fetched when one comes near its door. */
	rooms?: Addresses;
	/** Layers nobody will look at in this city; their parts are not even built. */
	unseen?: readonly Layer[];
};
export type Stats = { calls: number; triangles: number; geometries: number; textures: number };

export class City {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(42, 16 / 9, 0.3, 9000);
	readonly renderer: WebGLRenderer;
	readonly light: Light;
	readonly pipeline: Pipeline;
	/** The ground, or the floor of an open room for whoever is no higher than `over` its vault. */
	height: (x: number, z: number, over?: number) => number = () => 0;
	walls?: Walls;
	quality: Quality = 'high';
	air: Air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	private parts: Part[] = [];
	private mixer?: Mixer;
	private rooms?: Rooms;
	private layers: readonly Layer[] = [];
	private mix: Mix = {};
	private own: Object3D[] = [];
	private lamp: Lamp;
	private picture: Picture;
	private shape: [number, number, number] = [4, 4, 1];
	private look = new Vector3();
	private crowns: Shade[] = [];

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({
			canvas,
			antialias: false,
			powerPreference: 'high-performance',
			logarithmicDepthBuffer: false
		});
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.scene.background = new Color(0x9fb4c8);
		this.light = new Light(this.scene);
		this.own = [...this.scene.children];
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
		this.lamp = this.light;
		this.picture = this.pipeline;
	}

	async open(files: Files, progress: (part: string) => void = () => {}): Promise<void> {
		progress('terrain');
		const terrain = await load<HeightMeta>(files.terrain);
		const plain = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
		this.height = files.lake ? seamed(plain) : plain;
		const { scene, camera, renderer } = this;
		const stage = { scene, camera, renderer, height: () => this.height };
		this.mixer = new Mixer(stage, files.kept ?? {}, this.own);
		progress('streets and squares');
		const names = ['ground', 'buildings', 'props', 'streets'] as const;
		const loaded = await Promise.all(names.map((n) => load(files[n])));
		const baked = Object.fromEntries(names.map((n, i) => [n, loaded[i]])) as Baked;
		if (files.lake) baked.props.arrays = plantsElsewhere(baked.props.arrays);
		const outlines = readOutlines(baked.buildings.arrays);
		this.walls = new Walls(outlines);
		this.grow(baked);
		progress('houses');
		const gone = replaced(outlines);
		// One list for all who draw houses: the faces of the houses ask replaced() again.
		if (files.lake) for (const i of atLake(outlines)) gone.add(i);
		this.add(
			'blocks',
			buildBlocks(baked.buildings.arrays, (i) => gone.has(i))
		);
		const kit: Kit = {
			baked,
			height: this.height,
			walls: this.walls,
			scene: this.scene,
			renderer: this.renderer,
			pass: (pass) => this.pipeline.join(pass)
		};
		for (const { name, layer, build } of PARTS) {
			if (files.unseen?.includes(layer)) continue;
			progress(name);
			this.join(build(kit));
		}
		await this.flood(files, kit, progress);
		this.pipeline.shade([...this.crowns, ...(files.lake ? TREES : [])], this.height);
		this.crowns = [];
		await this.furnish(files, outlines);
	}

	/** The ground, and the grass on it wherever the map says so. */
	private grow({ ground, props }: Baked): void {
		const { at, trees } = props.arrays as { at: Int32Array; trees: Uint8Array };
		const shades = Array.from({ length: trees.length / 3 }, (_, i) => ({
			x: at[i * 3 + 1]! / 100,
			z: at[i * 3 + 2]! / 100,
			tall: trees[i * 3 + 1]! / 10,
			wide: trees[i * 3 + 2]! / 10
		}));
		this.crowns = shades;
		const wide = wideGreen(ground.arrays, shades);
		const green: GreenAt = (x, z, out) =>
			seam.uLakeThere.value && inLake(x, z) ? bare(out) : wide(x, z, out);
		const meadow = buildMeadow({ green, height: this.height });
		const { object, material } = buildGround(ground.arrays, this.height);
		meadow.onGreen(material, 'IS_GREEN ? 1.0 : 0.0');
		this.add('map', object);
		this.join(meadow);
	}

	/** Lets the water in: rivers and streams, and the lake with everything that lives on it. */
	private async flood(files: Files, kit: Kit, progress: (part: string) => void): Promise<void> {
		const { scene, renderer, height } = this;
		const { pass } = kit;
		if (files.water) {
			progress('rivers');
			const water = await load(files.water);
			// The lake answers for its own water; to swim or row nobody has to know whose it is.
			const guests = files.lake ? [{ holds: inLake, waterAt: lakeAt }] : [];
			this.join(buildWater({ scene, height, pass, baked: { water }, guests }));
		}
		if (!files.lake) return;
		progress('the lake');
		this.join(await lakePart({ scene, renderer, height, pass, inCity: true }, files.lake));
		seam.uLakeThere.value = 1;
	}

	/** Opens the rooms one can walk into: from now on floors and walls know them too. */
	private async furnish(files: Files, outlines: ReturnType<typeof readOutlines>): Promise<void> {
		const near = beside(files.terrain);
		const shelf = new Shelf((name) => files.rooms?.[name] ?? near(name));
		const ground = this.height;
		const rooms = new Rooms(this.renderer, this.scene, ground, shelf);
		this.rooms = rooms;
		this.scene.add(rooms.object);
		this.height = (x, z, over) => rooms.floor(x, z, over) ?? ground(x, z);
		this.walls = new OpenWalls(outlines, rooms);
		// A tool that takes stills cannot wait for a file later, so it gets all of them now.
		if (!files.rooms && !files.unseen?.includes('rooms')) await rooms.ready();
	}

	private add(layer: Layer, object: Object3D, update: Part['update'] = () => {}): void {
		this.join({ layer, object, update, dispose: () => {} });
	}

	/** Adds a part to the city; it is told about every frame from now on. */
	join(part: Part): void {
		this.parts.push(part);
		this.scene.add(part.object);
	}

	/** Loads the kept versions some mixes name, and the rooms near some eyes, for a film to cut to. */
	async prepare(mixes: Mix[], eyes: readonly Pose['eye'][] = []): Promise<void> {
		if (!this.mixer) throw new Error('open the city first');
		await Promise.all([
			this.mixer.prepare(mixes),
			eyes.length ? this.rooms?.ready(eyes.map(([x, , z]) => [x, z] as const)) : undefined
		]);
	}

	/** What stands in the city: layers, each in its newest version or the one the mix names. */
	show(layers: readonly Layer[], mix: Mix = {}): void {
		this.layers = layers;
		this.mix = mix;
		if (this.rooms) this.rooms.object.visible = layers.includes('rooms');
		this.rest(false);
		this.mixer?.show(layers, mix);
		this.lamp = this.mixer?.lamp(mix) ?? this.light;
		const picture = this.mixer?.picture(mix) ?? this.pipeline;
		if (picture !== this.picture) {
			this.picture = picture;
			picture.size(...this.shape);
		}
	}

	/** Inside a room the city rests, all but the sky: its light still falls through the windows. */
	private rest(quiet: boolean): void {
		const { layers, mix } = this;
		for (const { layer, object } of this.parts)
			object.visible =
				layers.includes(layer) && !wanted(mix, layer) && (!quiet || layer === 'weather');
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
		const { rooms } = this;
		rooms?.look(this.camera, dt);
		this.rest(!!rooms?.quiet);
		share(frame);
		for (const part of this.parts) if (part.object.visible) part.update(frame);
		this.mixer?.update(frame);
		if (rooms) {
			rooms.update(frame, this.light);
			this.renderer.toneMappingExposure = rooms.exposure(this.lamp.exposure, this.air.night);
		}
		this.picture.render(rooms?.calm(frame) ?? frame);
		const { render, memory } = this.renderer.info;
		return {
			calls: render.calls,
			triangles: render.triangles,
			geometries: memory.geometries,
			textures: memory.textures
		};
	}
}
