// The stadium with nothing around it but the city's sky, a plain and a few grey houses: the page
// behind film/stadium.ts, for whoever builds here. It stands where it stands in the city, so
// everything has the numbers it will have there.
import {
	ACESFilmicToneMapping,
	BoxGeometry,
	type BufferAttribute,
	IcosahedronGeometry,
	InstancedMesh,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	Quaternion,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import type { HeightAt } from '../../city/height';
import type { World } from '../../film/types';
import { airFor } from '../air';
import { loadPhotos } from '../materials';
import type { Frame, Part, Quality } from '../part';
import type { Kit } from '../parts';
import { Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, weathered } from '../surface';
import { buildStadium } from '.';
import { made } from '../render/queue';
import { CENTRE, LAND, LEVEL, toCity, toStadium } from './plan/frame';
import { atStadium, stadiumLand } from './seam';
import { openPeople } from '../people/measured';

type V3 = [number, number, number];

/** Level, but for the high bank in the west. */
const height = stadiumLand((x, z) => {
	const down = (-94 - toStadium(x, z)[0]) * LAND.fall;
	return LEVEL + Math.max(Math.min(-down, 0), LAND.foot);
});

/** The land around, finer near by; under the stadium's own ground it keeps out of the way. */
function land(at: HeightAt): Mesh {
	const shape = new PlaneGeometry(2, 2, 260, 260).rotateX(-Math.PI / 2);
	const p = shape.getAttribute('position') as BufferAttribute;
	const wide = (t: number) => 1400 * (0.22 * t + 0.78 * t ** 3);
	for (let i = 0; i < p.count; i++) {
		const [x, z] = [CENTRE[0] + wide(p.getX(i)), CENTRE[1] + wide(p.getZ(i))];
		p.setXYZ(i, x, at(x, z) - (atStadium(x, z, 8) ? 0.3 : 0), z);
	}
	shape.computeVertexNormals();
	const mesh = new Mesh(
		shape,
		weathered(new MeshStandardMaterial({ color: 0x77766e, roughness: 0.95 }), {
			colour: 'diffuseColor.rgb *= 0.7 + 0.5 * cityNoise(vCity.xz * 0.2);'
		})
	);
	mesh.receiveShadow = true;
	return mesh;
}

/** Grey houses across the streets and the trees of the slope, so that the sky has an edge. */
function around(at: HeightAt): Object3D[] {
	const chance = (i: number) => Math.abs(Math.sin(i * 127.1) * 43758.5453) % 1;
	const [houses, trees]: Matrix4[][] = [[], []];
	const still = new Quaternion();
	const put = (list: Matrix4[], x: number, z: number, y: number, size: V3) => {
		const [a, b] = toCity(x, z);
		list.push(new Matrix4().compose(new Vector3(a, at(a, b) + y, b), still, new Vector3(...size)));
	};
	for (let i = 0; i < 44; i++) {
		const tall = 13 + 8 * chance(i);
		put(houses!, 120 + 16 * chance(i + 70), -330 + i * 15, tall / 2, [17, tall, 14.4]);
		put(houses!, -90 + i * 15, 100 + 14 * chance(i + 40), tall / 2, [14.4, tall, 16]);
		put(houses!, -30 + i * 15, -110 - 14 * chance(i + 9), tall / 2 - 1, [14.4, tall - 2, 15]);
	}
	for (let i = 0; i < 120; i++) {
		const tall = 11 + 9 * chance(i);
		const [x, z] = [-112 - 60 * chance(i + 11), -130 + 260 * chance(i + 23)];
		put(trees!, x, z, tall * 0.62, [tall * 0.36, tall * 0.42, tall * 0.36]);
	}
	const lump = new IcosahedronGeometry(1, 3);
	const leaves = weathered(new MeshStandardMaterial({ color: 0x3f4a20, roughness: 0.9 }), {
		colour: `diffuseColor.rgb *= (0.3 + 1.3 * cityNoise(vCity.xz * 0.9 + vCity.y * 1.3))
			* (0.6 + 0.8 * cityNoise(vCity.zx * 3.1 - vCity.y * 2.7));`
	});
	const wall = weathered(new MeshStandardMaterial({ color: 0xb4a78f, roughness: 0.9 }), {});
	return [[lump, leaves, trees!] as const, [new BoxGeometry(1, 1, 1), wall, houses!] as const].map(
		([shape, skin, list]) => {
			const mesh = new InstancedMesh(shape, skin, list.length);
			list.forEach((m, i) => mesh.setMatrixAt(i, m));
			mesh.castShadow = mesh.receiveShadow = true;
			mesh.frustumCulled = false;
			return mesh;
		}
	);
}

export class StadiumSolo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.12, 9000);
	readonly renderer: WebGLRenderer;
	private light: Light;
	private pipeline: Pipeline;
	private parts: Part[] = [];

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	async open(width: number, height_: number, photos: boolean): Promise<string> {
		await openPeople();
		this.camera.aspect = width / height_;
		this.pipeline.size(width, height_, 1);
		const began = performance.now();
		const { scene, renderer } = this;
		const kit = {
			...{ scene, renderer, height },
			pass: (pass: Parameters<Kit['pass']>[0]) => this.pipeline.join(pass)
		} as unknown as Kit;
		if (photos) await loadPhotos(renderer, '/assets/materials/grown.bin');
		scene.add(land(height), ...around(height));
		this.pipeline.shade([], height);
		for (const part of [buildSky(kit), made(buildStadium(kit))]) {
			this.parts.push(part);
			scene.add(part.object);
		}
		return `${Math.round(performance.now() - began)} ms`;
	}

	/** Eye and look in the stadium's own metres: x along the pitch, y over the grass, z across it. */
	look(eye: V3, look: V3, fov: number, world: World, second: number, quality: Quality) {
		const { camera, light, renderer } = this;
		const { hour, season, weather } = world;
		const over = ([x, y, z]: V3) => {
			const [a, b] = toCity(x, z);
			return new Vector3(a, LEVEL + y, b);
		};
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.copy(over(eye));
		const at = over(look);
		camera.lookAt(at);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		const start = performance.now();
		let stats = {};
		const step = (i: number, draw: boolean) => {
			const frame: Frame = {
				...{ dt: i > 1 ? 0 : 1 / 30, time: second - i / 30, camera, look: at, above: eye[1] },
				...{ sun: light.now, air, quality }
			};
			share(frame);
			for (const part of this.parts) part.update(frame);
			if (!draw) return;
			this.pipeline.render(frame);
			const { render, memory, programs } = renderer.info;
			stats = {
				...{ calls: render.calls, triangles: render.triangles, textures: memory.textures },
				...{ programs: programs?.length, ms: Math.round(performance.now() - start) }
			};
		};
		// First everything is built; then one picture fills what the next leans on: light, shadows.
		step(3, false);
		step(1, true);
		step(0, true);
		// Read in the same breath as it was drawn, before the browser clears it.
		const picture = renderer.domElement.toDataURL('image/jpeg', 0.93);
		// Once more without the stadium: the difference is what it costs, shadows included.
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

const solo = new StadiumSolo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: StadiumSolo }).solo = solo;
