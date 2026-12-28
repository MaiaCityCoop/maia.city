// Where a city is drawn: the canvas with its card, the camera, the light, the picture's own steps,
// and whoever stands in it. The first picture (stream/early) begins with nothing but this, and the
// whole city (city.ts) goes on with the very same one, so the picture never stops in between.
import {
	ACESFilmicToneMapping,
	Color,
	type Object3D,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import type { Pose } from '../film/path';
import type { Layer, Mix, World } from '../film/types';
import { airFor, easeAir } from './air';
import { type Air, type Frame, type Quality, tell } from './part';
import { Arrival } from './render/arrival';
import { Pipeline } from './render/pipeline';
import { Still } from './render/still';
import { Light } from './sky/light';
import { Standing } from './standing';
import type { Stream } from './stream';
import { DAY, sunAt } from './sun';
import { share } from './surface';

export type Stats = { calls: number; triangles: number; geometries: number; textures: number };
/** Width and height of the page, pixels drawn for each of its own, and shown for each, if frames are
 * gathered (render/pipeline.ts). */
export type Shape = [width: number, height: number, ratio: number, screen: number];

export class Stage {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(42, 16 / 9, 0.3, 9000);
	readonly renderer: WebGLRenderer;
	readonly light: Light;
	/** What the newest light is made of; it rests while a kept version shines. */
	readonly own: Object3D[];
	readonly pipeline: Pipeline;
	/** Shows new parts to somebody who is looking on already, each when it is ready. */
	readonly arrival: Arrival;
	/** Who stands in it; whoever moves hears of all that comes and goes (move/comings.ts). */
	readonly standing: Standing;
	/** What comes and goes with the eye. */
	stream?: Stream;
	quality: Quality = 'high';
	air: Air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	shape: Shape = [4, 4, 1, 0];
	readonly look = new Vector3();
	/** The height one stands at. */
	height: (x: number, z: number, over?: number) => number = () => 0;

	/** `gathers`: the page may lay many frames to one picture, so its surfaces are written for it. */
	constructor(canvas: HTMLCanvasElement, gathers = false) {
		this.renderer = new WebGLRenderer({
			...{ canvas, antialias: false, depth: !gathers },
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
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera, gathers);
		this.arrival = new Arrival(this.pipeline.ahead);
		this.standing = new Standing(this.scene, this.arrival);
	}

	show(layers: readonly Layer[], mix: Mix = {}): void {
		this.standing.show(layers, mix);
	}

	size(width: number, height: number, ratio = 1, screen = 0): void {
		this.shape = [width, height, ratio, screen];
		this.pipeline.size(width, height, ratio, screen);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
	}

	/** Eases towards a world; without a time it is there at once. */
	set(world: World, hour: number, dt = 0): void {
		const to = airFor(world.season, world.weather, hour, sunAt(DAY[world.season], hour));
		this.air = dt ? easeAir(this.air, to, dt) : to;
		this.light.set(this.air);
		this.renderer.toneMappingExposure = this.light.exposure;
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
		this.light.follow(this.camera, this.look);
	}

	draw(time = 0, dt = 0): Stats {
		const { arrival, camera, height, renderer, standing, stream } = this;
		arrival.start();
		const { x, y, z } = camera.position;
		const frame: Frame = {
			...{ dt, time, camera, look: this.look, above: y - height(x, z) },
			...{ sun: this.light.now, air: this.air, quality: this.quality }
		};
		stream?.update(frame);
		standing.look(frame);
		standing.rest(false, !dt);
		share(frame);
		tell(standing.parts, frame);
		this.pipeline.render(frame);
		const { memory, render } = renderer.info;
		const drawn = { calls: render.calls, triangles: render.triangles, ...memory };
		arrival.step(frame, stream?.keeper.took);
		return drawn;
	}
}
