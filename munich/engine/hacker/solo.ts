// The bridge and its tracks with nothing around them but sky, bare land and grey blocks where the
// houses stand: the page behind film/hacker.ts, for whoever builds here.
import {
	ACESFilmicToneMapping,
	BufferAttribute,
	BufferGeometry,
	ExtrudeGeometry,
	Mesh,
	MeshStandardMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	Shape,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightField, type HeightMeta } from '../../city/height';
import { readOutlines } from '../../city/outlines';
import { load } from '../../city/pack';
import type { World } from '../../film/types';
import { airFor } from '../air';
import { loadPhotos } from '../materials';
import type { Frame, Part, Quality } from '../part';
import type { Kit } from '../parts';
import { type Pass, Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, shared, weathered } from '../surface';
import { buildHacker } from '.';
import { made } from '../render/queue';
import { MIDDLE } from './plan';
import { bodiesAtHacker, hackerLand } from './seam';
import { openPeople } from '../people/measured';

type V3 = [number, number, number];

/** The land around, eight metres from point to point. */
function ground(land: (x: number, z: number) => number): Mesh {
	const [x0, z0, x1, z1, step] = [-2816, -1096, -1104, 200, 8];
	const [w, h] = [(x1 - x0) / step + 1, (z1 - z0) / step + 1];
	const at = new Float32Array(w * h * 3);
	const index: number[] = [];
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const [x, z] = [x0 + i * step, z0 + j * step];
			at.set([x, land(x, z), z], (j * w + i) * 3);
			if (!i || !j) continue;
			const a = j * w + i;
			index.push(a - w - 1, a - 1, a, a - w - 1, a, a - w);
		}
	const shape = new BufferGeometry();
	shape.setAttribute('position', new BufferAttribute(at, 3));
	shape.setIndex(index);
	shape.computeVertexNormals();
	const mesh = new Mesh(
		shape,
		weathered(new MeshStandardMaterial({ color: 0x8a8880, roughness: 0.95 }), {
			colour: 'diffuseColor.rgb *= 0.75 + 0.4 * cityNoise(vCity.xz * 0.2);'
		})
	);
	mesh.receiveShadow = true;
	return mesh;
}

export class HackerSolo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.12, 9000);
	readonly renderer: WebGLRenderer;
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

	async open(width: number, height: number, photos: boolean): Promise<string> {
		await openPeople();
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const { scene, renderer } = this;
		const began = performance.now();
		const terrain = await load<HeightMeta>('/assets/terrain.bin');
		const land = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
		this.height = hackerLand(land);
		const [streets, buildings, lines] = await Promise.all([
			load('/assets/streets.bin'),
			load('/assets/buildings.bin'),
			load('/assets/lines.bin')
		]);
		const kit = {
			...{ scene, renderer, height: this.height },
			baked: { streets, buildings, lines },
			pass: (pass: Pass) => this.pipeline.join(pass)
		} as unknown as Kit;
		if (photos) await loadPhotos(renderer, '/assets/materials/grown.bin');
		this.join(buildSky(kit));
		scene.add(ground(land));
		this.houses(readOutlines(buildings.arrays));
		this.pipeline.shade([], land);
		this.join(made(buildHacker(kit)));
		return `${Math.round(performance.now() - began)} ms`;
	}

	/** Grey blocks where the houses near the tracks stand. */
	private houses(list: ReturnType<typeof readOutlines>): void {
		const gone = bodiesAtHacker(list);
		const near = list.filter((o) => {
			const [x, z] = o.ring[0]!;
			return !gone.has(o.i) && Math.abs(x - MIDDLE[0]) < 750 && Math.abs(z - MIDDLE[1]) < 420;
		});
		const shapes = near.map(({ ring, base, bottom, top }) => {
			const shape = new Shape();
			ring.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
			return new ExtrudeGeometry(shape, { depth: Math.max(top - bottom, 0.5), bevelEnabled: false })
				.rotateX(-Math.PI / 2)
				.translate(0, base + bottom - 0.3, 0);
		});
		const mesh = new Mesh(
			mergeGeometries(shapes),
			new MeshStandardMaterial({ color: 0xb9b2a2, roughness: 0.9 })
		);
		mesh.castShadow = mesh.receiveShadow = true;
		this.scene.add(mesh);
	}

	private join(part: Part): void {
		this.parts.push(part);
		this.scene.add(part.object);
	}

	look(eye: V3, look: V3, fov: number, world: World, second: number, quality: Quality) {
		const { camera, light, renderer } = this;
		const { hour, season } = world;
		// 'clear-bare' is a clear sky whose clouds throw no shadow, to tell what is their doing.
		const [weather = 'clear', bare] = world.weather.split('-') as [World['weather'], string?];
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(...eye);
		const at = new Vector3(...look);
		camera.lookAt(at);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		let stats = {};
		const start = performance.now();
		const step = (i: number, draw: boolean) => {
			const frame: Frame = {
				...{ dt: 1 / 30, time: second - i / 30, camera, look: at, above: eye[1] + 3 },
				...{ sun: light.now, air, quality }
			};
			share(frame);
			for (const part of this.parts) part.update(frame);
			if (bare) shared.uCloudDark.value = 0;
			if (!draw) return;
			this.pipeline.render(frame);
			const { render, memory } = renderer.info;
			const { calls, triangles } = render;
			stats = {
				...{ calls, triangles, textures: memory.textures },
				ms: Math.round(performance.now() - start)
			};
		};
		// First everything is built; then a picture only fills what later ones lean on: the sky's
		// light, the shadows.
		for (let i = 40; i > 1; i--) step(i, false);
		step(1, true);
		step(0, true);
		// Read in the same breath as it was drawn, before the browser clears it.
		const picture = renderer.domElement.toDataURL('image/jpeg', 0.93);
		// Once more without the bridge: the difference is what it costs, shadows included.
		const all = stats as { calls: number; triangles: number };
		const { object } = this.parts.at(-1)!;
		object.visible = false;
		step(0, true);
		object.visible = true;
		const rest = stats as typeof all;
		const own = { ownCalls: all.calls - rest.calls, ownTriangles: all.triangles - rest.triangles };
		return { stats: { ...all, ...own }, picture };
	}
}

const solo = new HackerSolo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: HackerSolo }).solo = solo;
