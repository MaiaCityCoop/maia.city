// The water with only what it mirrors: the real sky and light, the land around, and if wanted the
// mapped trees and the bridges. The page behind film/water.ts.
import {
	ACESFilmicToneMapping,
	BufferAttribute,
	BufferGeometry,
	Mesh,
	MeshStandardMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import { type HeightAt, type HeightMeta, heightField } from '../../city/height';
import { load } from '../../city/pack';
import type { World } from '../../film/types';
import { airFor } from '../air';
import type { Frame, Part, Quality } from '../part';
import type { Kit } from '../parts';
import { buildPlants } from '../plants';
import type { Pass } from '../render/pipeline';
import { Pipeline } from '../render/pipeline';
import { buildRiverside } from '../riverside';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, weathered } from '../surface';
import type { WaterMeta } from './file';
import { HOLES_GLSL, holes } from './holes';
import { buildWater } from './index';
import { inside } from './material';
import type { Cells } from './cells';
import { waterAt } from './surface';

type V3 = readonly [number, number, number];

/** Two squares of land around a place, fine within and coarse without, open where water is. */
function land(height: HeightAt, x0: number, z0: number, step: number, span: number, drop: number) {
	const n = Math.ceil(span / step);
	const at = new Float32Array((n + 1) ** 2 * 3);
	const faces: number[] = [];
	for (let j = 0, o = 0; j <= n; j++)
		for (let i = 0; i <= n; i++) {
			const [x, z] = [x0 + (i - n / 2) * step, z0 + (j - n / 2) * step];
			at[o++] = x;
			at[o++] = height(x, z) - drop;
			at[o++] = z;
			if (i === n || j === n) continue;
			const a = j * (n + 1) + i;
			faces.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
		}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(at, 3));
	g.setIndex(faces);
	g.computeVertexNormals();
	return g;
}

export class WaterStage {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.3, 9000);
	readonly renderer: WebGLRenderer;
	readonly waterAt = waterAt;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private parts: Part[] = [];
	private sheet?: Cells;
	private floor: Mesh[] = [];
	private turf?: MeshStandardMaterial;
	private height: HeightAt = () => 0;
	private readonly at = new Vector3();

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	async open(width: number, height: number, only: string[]): Promise<Record<string, number>> {
		const { scene, renderer, pipeline } = this;
		this.camera.aspect = width / height;
		pipeline.size(width, height, 1);
		const file = <M>(name: string) => load<M>(`/assets/${name}.bin`);
		const [terrain, water] = [await file<HeightMeta>('terrain'), await file<WaterMeta>('water')];
		this.height = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
		const pass = (p: Pass) => pipeline.join(p);
		const baked: Record<string, unknown> = { water };
		const kit = { scene, renderer, pass, height: this.height, baked } as unknown as Kit;
		const took: Record<string, number> = {};
		const add = (name: string, make: () => Part) => {
			const start = performance.now();
			const part = make();
			this.parts.push(part);
			scene.add(part.object);
			took[name] = Math.round(performance.now() - start);
		};
		add('sky', () => buildSky(kit));
		add('water', () => {
			const river = buildWater({ scene, height: this.height, pass, baked: { water } });
			this.sheet = river.sheet;
			return river;
		});
		this.turf = this.pierced();
		if (only.includes('trees')) {
			baked.props = await file('props');
			add('trees', () => buildPlants(kit));
		}
		if (only.includes('bridges')) {
			baked.streets = await file('streets');
			add('bridges', () => buildRiverside(kit));
		}
		return took;
	}

	/** Grass with holes where the water is, the way the city's ground can hand over too. */
	private pierced(): MeshStandardMaterial {
		const material = weathered(new MeshStandardMaterial({ roughness: 1 }), {
			head: HOLES_GLSL,
			colour: `if (inWater(vCity.xz)) discard;
				float patchy = cityNoise(vCity.xz * 0.7) * 0.6 + cityNoise(vCity.xz * 3.1) * 0.4;
				diffuseColor.rgb = mix(vec3(0.075, 0.1, 0.03), vec3(0.13, 0.14, 0.052), patchy);
				diffuseColor.rgb *= 0.7 + 0.6 * cityNoise(vCity.xz * 23.0);`
		});
		const weather = material.onBeforeCompile;
		material.onBeforeCompile = (shader, renderer) => {
			weather.call(material, shader, renderer);
			Object.assign(shader.uniforms, holes);
			shader.vertexShader = inside(shader.vertexShader);
			shader.fragmentShader = inside(shader.fragmentShader);
		};
		return material;
	}

	private ground(x: number, z: number): void {
		for (const mesh of this.floor) {
			this.scene.remove(mesh);
			mesh.geometry.dispose();
		}
		const near = land(this.height, x, z, 4, 900, 0);
		const wide = land(this.height, x, z, 40, 5000, 1.5);
		this.floor = [near, wide].map((g) => {
			const mesh = new Mesh(g, this.turf);
			mesh.receiveShadow = true;
			this.scene.add(mesh);
			return mesh;
		});
	}

	/** Where feet would be: on the water, on the gravel beside it, or on the land. */
	private stand(x: number, z: number, second: number): number {
		const wet = waterAt(x, z, second);
		if (wet) return wet.level;
		const { sheet } = this;
		if (!sheet?.read(x, z) || sheet.here.edge <= 0) return this.height(x, z);
		return sheet.here.level + Math.max(sheet.here.bed, 0);
	}

	/** Eye and look: x, metres over the water there or else over the land, z. */
	look(eye: V3, look: V3, fov: number, world: World, second: number, quality: Quality = 'high') {
		const { camera, light, renderer, at } = this;
		const { hour, season, weather } = world;
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		this.ground(look[0], look[2]);
		const over = ([x, y, z]: V3) => this.stand(x, z, second) + y;
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(eye[0], over(eye), eye[2]);
		camera.lookAt(at.set(look[0], over(look), look[2]));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		const start = performance.now();
		const above = eye[1];
		const frame: Frame = {
			...{ dt: 1 / 30, time: second, camera, look: at, above, sun: light.now, air, quality }
		};
		share(frame);
		for (const part of this.parts) part.update(frame);
		this.pipeline.render(frame);
		renderer.getContext().finish();
		const { render, memory } = renderer.info;
		return {
			calls: render.calls,
			triangles: render.triangles,
			textures: memory.textures,
			ms: Math.round(performance.now() - start)
		};
	}
}

const canvas = document.querySelector('canvas');
if (canvas) (globalThis as unknown as { water: WaterStage }).water = new WaterStage(canvas);
