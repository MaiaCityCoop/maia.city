// Loads the baked city and draws it. The film, the free camera and the capture tool all drive this
// one object, so what a clip shows is what a visitor sees.
import {
	ACESFilmicToneMapping,
	Color,
	PCFSoftShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer,
	type Object3D
} from 'three';
import { heightField, type HeightAt, type HeightMeta } from '../city/height';
import { readOutlines, Walls } from '../city/outlines';
import { load } from '../city/pack';
import type { Layer, Mix, World } from '../film/types';
import type { Lamp, Picture } from '../versions/version';
import { airFor, easeAir } from './air';
import type { Pose } from '../film/path';
import { buildBlocks } from './facades/blocks';
import { buildGround } from './ground';
import { replaced } from './landmarks/replaced';
import { Light } from './sky/light';
import { Mixer, wanted } from './mixer';
import { type Baked, type Kit, PARTS } from './parts';
import { Pipeline } from './render/pipeline';
import type { Air, Frame, Part, Quality } from './part';
import { DAY, sunAt } from './sun';
import { share } from './surface';
import { buildTrees } from './plants';

export type Files = Record<'terrain' | keyof Baked, string> & {
	/** Addresses of the kept versions' map data, by name. */
	kept?: Record<string, string>;
};
export type Stats = { calls: number; triangles: number; geometries: number; textures: number };

export class City {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(42, 16 / 9, 0.3, 9000);
	readonly renderer: WebGLRenderer;
	readonly light: Light;
	readonly pipeline: Pipeline;
	height: HeightAt = () => 0;
	walls?: Walls;
	quality: Quality = 'high';
	air: Air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	private parts: Part[] = [];
	private mixer?: Mixer;
	private own: Object3D[] = [];
	private lamp: Lamp;
	private picture: Picture;
	private shape: [number, number, number] = [4, 4, 1];
	private look = new Vector3();

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({
			canvas,
			antialias: true,
			powerPreference: 'high-performance',
			logarithmicDepthBuffer: false
		});
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFSoftShadowMap;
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
		this.height = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
		const { scene, camera, renderer } = this;
		const stage = { scene, camera, renderer, height: () => this.height };
		this.mixer = new Mixer(stage, files.kept ?? {}, this.own);
		progress('streets and squares');
		const names = ['ground', 'buildings', 'props', 'streets'] as const;
		const loaded = await Promise.all(names.map((n) => load(files[n])));
		const baked = Object.fromEntries(names.map((n, i) => [n, loaded[i]])) as Baked;
		const outlines = readOutlines(baked.buildings.arrays);
		this.walls = new Walls(outlines);
		this.add('map', buildGround(baked.ground.arrays, this.height));
		progress('houses');
		const gone = replaced(outlines);
		this.add(
			'blocks',
			buildBlocks(baked.buildings.arrays, (i) => gone.has(i))
		);
		progress('trees');
		this.add('trees', buildTrees(baked.props.arrays, this.height));
		const kit: Kit = {
			baked,
			height: this.height,
			walls: this.walls,
			scene: this.scene,
			renderer: this.renderer,
			pass: (pass) => this.pipeline.join(pass)
		};
		for (const { name, build } of PARTS) {
			progress(name);
			this.join(build(kit));
		}
	}

	private add(layer: Layer, object: Object3D, update: Part['update'] = () => {}): void {
		this.join({ layer, object, update, dispose: () => {} });
	}

	/** Adds a part to the city; it is told about every frame from now on. */
	join(part: Part): void {
		this.parts.push(part);
		this.scene.add(part.object);
	}

	/** Loads the kept versions some mixes name, so that showing them later takes no time. */
	prepare(mixes: Mix[]): Promise<void> {
		if (!this.mixer) throw new Error('open the city first');
		return this.mixer.prepare(mixes);
	}

	/** What stands in the city: layers, each in its newest version or the one the mix names. */
	show(layers: readonly Layer[], mix: Mix = {}): void {
		for (const part of this.parts)
			part.object.visible = layers.includes(part.layer) && !wanted(mix, part.layer);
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

	/** Heights in a pose are over the ground below, so a street shot stays at eye level on a hill. */
	aim({ eye, look, fov }: Pose): void {
		const over = ([x, y, z]: Pose['eye']): Pose['eye'] => [x, y + this.height(x, z), z];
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
		share(frame);
		for (const part of this.parts) if (part.object.visible) part.update(frame);
		this.mixer?.update(frame);
		this.picture.render(frame);
		const { render, memory } = this.renderer.info;
		return {
			calls: render.calls,
			triangles: render.triangles,
			geometries: memory.geometries,
			textures: memory.textures
		};
	}
}
