// One block of houses alone, with its gateways and yards, under the city's own sky and on its own
// ground: the page behind film/yards.ts. It opens in a fraction of the time of the whole city.
import {
	ACESFilmicToneMapping,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import { heightField, type HeightMeta } from '../../city/height';
import { load } from '../../city/pack';
import type { World } from '../../film/types';
import { airFor } from '../air';
import { buildFacades } from '../facades';
import { Blocks } from '../facades/blocks';
import { readHouses } from '../facades/houses';
import { buildGround } from '../ground';
import type { Frame, Part } from '../part';
import type { Baked, Kit } from '../parts';
import { type Pass, Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share } from '../surface';
import { buildYards } from '.';
import { floorAt, placeIn, type WayIn, waysIn } from './plan';

/** Houses that stand this near to the place one looks at are built. */
const AROUND = 130;
/** Metres in from the street's mouth and to the right, over the floor: the eye, and what it sees. */
export type View = { eye: [number, number, number]; to: [number, number, number]; fov: number };

export class YardSolo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.12, 6000);
	readonly renderer: WebGLRenderer;
	ways: WayIn[] = [];
	private light: Light;
	private pipeline: Pipeline;
	private parts: Part[] = [];
	private height: Kit['height'] = () => 0;

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	/** Builds the houses around some places, x and z each. */
	async open(width: number, height: number, places: [number, number][]): Promise<string> {
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const { scene, renderer } = this;
		const began = performance.now();
		const names = ['terrain', 'ground', 'buildings', 'props', 'streets'] as const;
		const [terrain, ...rest] = await Promise.all(names.map((n) => load(`/assets/${n}.bin`)));
		this.height = heightField(terrain!.meta as HeightMeta, terrain!.arrays.cm as Int16Array);
		const baked = Object.fromEntries(rest.map((file, i) => [names[i + 1]!, file])) as Baked;
		const { arrays } = baked.buildings;
		this.ways = waysIn(arrays, this.height);
		const kit = {
			...{ scene, renderer, height: this.height, baked },
			pass: (pass: Pass) => this.pipeline.join(pass)
		} as unknown as Kit;
		this.join(buildSky(kit));
		scene.add(buildGround(baked.ground.arrays, this.height).object);
		const near = new Set(
			readHouses(arrays)
				.filter(({ rings: [ring] }) =>
					places.some(([x, z]) => ring!.some((s) => Math.hypot(s.ax - x, s.az - z) < AROUND))
				)
				.map((h) => h.i)
		);
		scene.add(new Blocks(arrays, (i) => !near.has(i), this.height, baked.ground.arrays));
		this.pipeline.shade([], this.height);
		this.join(buildFacades(kit));
		this.join(buildYards(kit));
		return `${near.size} houses in ${Math.round(performance.now() - began)} ms`;
	}

	private join(part: Part): void {
		this.parts.push(part);
		this.scene.add(part.object);
	}

	/** A picture taken from a way, or from anywhere: `at` is an eye, a yaw and a tilt in degrees. */
	look(way: number | [number, number, number, number], view: View, world: World, second: number) {
		const { camera } = this;
		const at = new Vector3();
		if (typeof way === 'number') {
			const w = this.ways[way]!;
			const spot = ([t, s, y]: View['eye'], out: Vector3) => {
				const [x, z] = placeIn(w, t, s);
				const inside = t > 0 && t < w.length;
				return out.set(x, (inside ? floorAt(w, t) : this.height(x, z)) + y, z);
			};
			spot(view.eye, camera.position);
			spot(view.to, at);
		} else {
			const [x, z, yaw, tilt] = way;
			const a = (yaw * Math.PI) / 180;
			camera.position.set(x, this.height(x, z) + view.eye[2], z);
			at.set(Math.sin(a), Math.tan((tilt * Math.PI) / 180), -Math.cos(a));
			at.multiplyScalar(20).add(camera.position);
		}
		camera.fov = view.fov;
		camera.updateProjectionMatrix();
		camera.lookAt(at);
		return this.draw(at, view.eye[2], world, second);
	}

	private draw(look: Vector3, above: number, world: World, second: number) {
		const { camera, light, renderer } = this;
		const { hour, season, weather } = world;
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, look);
		renderer.toneMappingExposure = light.exposure;
		const step = (i: number, draw: boolean) => {
			const frame: Frame = {
				...{ dt: 1 / 30, time: second - i / 30, camera, look, above },
				...{ sun: light.now, air, quality: 'high' }
			};
			share(frame);
			for (const part of this.parts) part.update(frame);
			if (draw) this.pipeline.render(frame);
		};
		for (let i = 20; i > 1; i--) step(i, false);
		step(1, true);
		step(0, true);
		const { calls, triangles } = renderer.info.render;
		const picture = renderer.domElement.toDataURL('image/jpeg', 0.93);
		return { stats: { calls, triangles }, picture };
	}
}

if (typeof document !== 'undefined')
	(globalThis as unknown as { solo: YardSolo }).solo = new YardSolo(
		document.querySelector('canvas')!
	);
