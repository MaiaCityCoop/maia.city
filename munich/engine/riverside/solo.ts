// What stands along the water with little around it: the real land, river, trees and sky, but no
// city to open. The page behind film/riverside.ts.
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
import { heightField, type HeightAt, type HeightMeta } from '../../city/height';
import { load } from '../../city/pack';
import type { World } from '../../film/types';
import { airFor } from '../air';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { buildPlants } from '../plants';
import { type Pass, Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, weathered } from '../surface';
import { buildWater, waterAt } from '../water';
import { ATLAS_GLSL, FIND_GLSL } from '../water/glsl/atlas';
import type { WaterUniforms } from '../water/material';
import { bridged, onDeck } from './decks';
import { buildRiverside } from './index';
import { openPeople } from '../people/measured';

type V3 = [number, number, number];
/** Metres the stage's land reaches, and between two of its corners. */
const SPAN = 900;
const STEP = 3;

export class Solo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.3, 9000);
	readonly renderer: WebGLRenderer;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private parts: Part[] = [];
	private land: HeightAt = () => 0;
	private height: HeightAt = () => 0;
	private turf = new MeshStandardMaterial();
	private floor?: Mesh;

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	async open(width: number, height: number, bare: boolean): Promise<void> {
		await openPeople();
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const terrain = await load<HeightMeta>('/assets/terrain.bin');
		this.land = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
		this.height = bridged(this.land);
		const names = ['streets', 'water', 'props'] as const;
		const files = await Promise.all(names.map((n) => load(`/assets/${n}.bin`)));
		const baked = Object.fromEntries(names.map((n, i) => [n, files[i]!]));
		const { renderer, scene } = this;
		const pass = (one: Pass) => this.pipeline.join(one);
		const kit = { baked, height: this.height, renderer, scene, pass } as unknown as Kit;
		const add = <P extends Part>(part: P): P => {
			this.parts.push(part);
			scene.add(part.object);
			return part;
		};
		add(buildSky(kit));
		// The river comes first: a bridge asks it how high it stands.
		const water = { scene, height: this.land, pass, baked: { water: files[1]! } };
		this.turf = pierced(add(buildWater(water)).uniforms);
		add(buildRiverside(kit));
		if (!bare) add(buildPlants(kit));
	}

	/** The bare land around one place; its material leaves out what the water draws. */
	private ground([cx, , cz]: V3): void {
		if (this.floor) {
			this.scene.remove(this.floor);
			this.floor.geometry.dispose();
		}
		const n = Math.ceil(SPAN / STEP);
		const [pos, index]: [number[], number[]] = [[], []];
		for (let j = 0; j <= n; j++)
			for (let i = 0; i <= n; i++) {
				const [x, z] = [cx + (i - n / 2) * STEP, cz + (j - n / 2) * STEP];
				pos.push(x, this.land(x, z), z);
				if (i === n || j === n) continue;
				const a = j * (n + 1) + i;
				index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
			}
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
		g.setIndex(index);
		g.computeVertexNormals();
		this.floor = new Mesh(g, this.turf);
		this.floor.receiveShadow = true;
		this.scene.add(this.floor);
	}

	/** Heights of eye and look count from the water, the land or the bridge below them. */
	look(eye: V3, look: V3, fov: number, { hour, season, weather }: World, second: number) {
		const { camera, light, renderer } = this;
		this.ground(look);
		const over = ([x, y, z]: V3): V3 => {
			const river = onDeck(x, z) ? null : waterAt(x, z, second);
			return [x, y + (river?.level ?? this.height(x, z)), z];
		};
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(...over(eye));
		const at = new Vector3(...over(look));
		camera.lookAt(at);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		const start = performance.now();
		const frame: Frame = {
			...{ dt: 0, time: second, camera, look: at, above: eye[1], sun: light.now, air },
			quality: 'high'
		};
		renderer.toneMappingExposure = light.exposure;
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

/** Grass with holes where the water is. */
function pierced(uniforms: WaterUniforms): MeshStandardMaterial {
	const material = weathered(new MeshStandardMaterial({ roughness: 1 }), {
		head: `${ATLAS_GLSL}\n${FIND_GLSL}`,
		colour: `if (waterEdge(vCity.xz) > 0.0) discard;
			float patchy = cityNoise(vCity.xz * 0.7) * 0.6 + cityNoise(vCity.xz * 3.1) * 0.4;
			diffuseColor.rgb = mix(vec3(0.075, 0.1, 0.03), vec3(0.13, 0.14, 0.052), patchy);
			diffuseColor.rgb *= 0.7 + 0.6 * cityNoise(vCity.xz * 23.0);`
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms);
	};
	return material;
}

(globalThis as unknown as { solo: Solo }).solo = new Solo(document.querySelector('canvas')!);
