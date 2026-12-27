// The lake with nothing of the city around it: the real sun, sky and picture steps. The page
// behind film/lake.ts.
import {
	ACESFilmicToneMapping,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	type ShaderMaterial,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import type { World } from '../../../film/types';
import { airFor } from '../../air';
import { loadPhotos } from '../../materials';
import type { Frame, Part, Quality } from '../../part';
import type { Kit } from '../../parts';
import { type Pass, Pipeline } from '../../render/pipeline';
import { buildSky } from '../../sky';
import { Light } from '../../sky/light';
import { DAY, sunAt } from '../../sun';
import { share } from '../../surface';
import { buildLake } from '..';
import { groundAt, LEVEL } from '../place';
import { loadPlan } from './plan';
import { openPeople } from '../../people/measured';

type V3 = readonly [number, number, number];
/** The photographed materials: as the city has them, at half their size but unpacked in a tenth of
 * the time, or not at all. */
export type Photos = 'full' | 'quick' | 'no';

/** The haze paints open country over the rim of the city's map, and the lake lies on that rim. */
function keepRim(pass: Pass): Pass {
	const { material } = pass as unknown as { material?: ShaderMaterial };
	if (material?.fragmentShader.includes('if (rim > 0.0)'))
		material.fragmentShader = material.fragmentShader.replace('if (rim > 0.0)', 'if (false)');
	return pass;
}

export class LakeStage {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.3, 9000);
	readonly renderer: WebGLRenderer;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private parts: Part[] = [];
	private readonly at = new Vector3();
	/** Milliseconds the processor was busy in the last picture, part by part. */
	private busy: Record<string, number> = {};

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	async open(
		width: number,
		height: number,
		only?: string[],
		photos: Photos = 'quick'
	): Promise<Record<string, number>> {
		await openPeople();
		const { scene, renderer } = this;
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const took: Record<string, number> = {};
		const timed = async <T>(name: string, work: () => T | Promise<T>): Promise<T> => {
			const start = performance.now();
			const done = await work();
			took[name] = Math.round(performance.now() - start);
			return done;
		};
		const pass = (p: Pass) => this.pipeline.join(keepRim(p));
		const plan = await timed('plan', () => loadPlan('/assets/lake.bin'));
		const kit = { scene, renderer, pass, plan, height: groundAt };
		// The first call decides for all: a file that is not there leaves every surface plain.
		const file = photos === 'no' ? '/assets/none.bin' : '/assets/materials/grown.bin';
		if (photos === 'quick') {
			const { extensions } = renderer;
			const has = extensions.has.bind(extensions);
			extensions.has = (name) => !/s3tc|rgtc/.test(name) && has(name);
		}
		await timed('photos', () => loadPhotos(renderer, file));
		const sky = await timed('sky', () => buildSky(kit as unknown as Kit));
		this.parts = [sky, ...(await timed('lake', () => buildLake(kit, only)))];
		scene.add(...this.parts.map((p) => p.object));
		return took;
	}

	/** Eye and look: x, metres over the ground or the water there, z. */
	look(eye: V3, look: V3, fov: number, world: World, second: number, quality: Quality = 'high') {
		const { camera, light, renderer, at } = this;
		const over = ([x, y, z]: V3): [number, number, number] => [
			x,
			Math.max(groundAt(x, z), LEVEL) + y,
			z
		];
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(...over(eye));
		camera.lookAt(at.set(...over(look)));
		const { hour, season, weather } = world;
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		const start = performance.now();
		// The first picture only fills what later ones lean on: the sky's light, the shadows.
		for (let i = 1; i >= 0; i--) this.draw(second - i / 30, i ? 0 : 1 / 30, eye[1], air, quality);
		renderer.getContext().finish();
		const { render, memory } = renderer.info;
		return {
			calls: render.calls,
			triangles: render.triangles,
			textures: memory.textures,
			js: this.busy,
			ms: Math.round(performance.now() - start)
		};
	}

	private draw(time: number, dt: number, above: number, air: Frame['air'], quality: Quality) {
		const { camera, light } = this;
		const frame: Frame = {
			...{ dt, time, camera, look: this.at, above, sun: light.now, air, quality }
		};
		share(frame);
		let last = performance.now();
		const took = (name: string) => {
			const now = performance.now();
			this.busy[name] = Math.round((now - last) * 10) / 10;
			last = now;
		};
		for (const part of this.parts) {
			part.update(frame);
			took(part.object.name || 'nameless');
		}
		this.pipeline.render(frame);
		took('picture');
	}
}

const canvas = document.querySelector('canvas');
if (canvas) (globalThis as unknown as { lake: LakeStage }).lake = new LakeStage(canvas);
