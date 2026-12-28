// The Theresienwiese with nothing around it but the city's bare ground, sky and lumps of green for
// the trees on its edge: the page behind film/wiesn.ts, for whoever builds here.
import {
	ACESFilmicToneMapping,
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	IcosahedronGeometry,
	InstancedMesh,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	Quaternion,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import { type HeightAt, heightField, type HeightMeta } from '../../city/height';
import { load } from '../../city/pack';
import type { World } from '../../film/types';
import { airFor } from '../air';
import { loadPhotos, material } from '../materials';
import type { Frame, Part, Quality } from '../part';
import type { Kit } from '../parts';
import { chance } from '../people/random';
import { Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, weathered } from '../surface';
import { buildWiesn } from '.';
import { atWiesn, onHill, WIESN_SEAM_GLSL, wiesnLand, wiesnSeam } from './seam';
import { also } from '../lake/seehaus/skins';
import { fest } from './fest';
import { offField, toCity, YEWS } from './site';
import { openPeople } from '../people/measured';

type V3 = [number, number, number];

/** The city's ground around, ten metres from point to point. */
function land(height: HeightAt): Mesh {
	const [x0, z0, step, w, h] = [-3000, -500, 10, 190, 240];
	const at = new Float32Array(w * h * 3);
	const index: number[] = [];
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const [x, z] = [x0 + i * step, z0 + j * step];
			at.set([x, height(x, z), z], (j * w + i) * 3);
			if (!i || !j) continue;
			const a = j * w + i;
			index.push(a - w - 1, a - 1, a, a - w - 1, a, a - w);
		}
	const shape = new BufferGeometry();
	shape.setAttribute('position', new BufferAttribute(at, 3));
	shape.setIndex(index);
	shape.computeVertexNormals();
	const skin = also(
		material('lawn', {
			weather: { head: WIESN_SEAM_GLSL, colour: 'if (atWiesn(vCity.xz, 0.3)) discard;' }
		}),
		'rim',
		(shader) => Object.assign(shader.uniforms, wiesnSeam)
	);
	const mesh = new Mesh(shape, skin);
	mesh.receiveShadow = true;
	return mesh;
}

/** Trees on the rim and the slope as lumps, and blocks for the houses beyond. */
function around(height: HeightAt): InstancedMesh[] {
	const lump = new IcosahedronGeometry(1, 3);
	const at = lump.getAttribute('position');
	const p = new Vector3();
	for (let i = 0; i < at.count; i++) {
		p.fromBufferAttribute(at, i);
		p.multiplyScalar(0.92 + 0.22 * Math.sin(p.x * 7 + p.y * 3) * Math.sin(p.z * 8 - p.y * 5));
		at.setXYZ(i, p.x, p.y, p.z);
	}
	lump.computeVertexNormals();
	const [trees, houses]: Matrix4[][] = [[], []];
	const still = new Quaternion();
	for (let a = -330; a < 420; a += 8)
		for (let b = -680; b < 480; b += 8) {
			const off = offField(a, b);
			const [x, z] = toCity(a + chance(a, b) * 6, b + chance(b, a) * 6);
			const hill = onHill(a, b, -20) && off > 6 && Math.abs(b) > 46;
			if ((off > 4 && off < 26 && Math.abs(b) > 46) || hill) {
				if (chance(a + 3, b) > 0.6) continue;
				const tall = 13 + chance(a, b + 9) * 8;
				const size = new Vector3(tall * 0.3, tall * 0.42, tall * 0.3);
				trees!.push(
					new Matrix4().compose(new Vector3(x, height(x, z) + tall * 0.55, z), still, size)
				);
			} else if (off > 60 && off < 130 && a % 24 === 6 && b % 24 === 0 && a > -200) {
				const tall = 16 + chance(a, b) * 7;
				houses!.push(
					new Matrix4().compose(
						new Vector3(x, height(x, z) + tall / 2, z),
						still,
						new Vector3(20, tall, 20)
					)
				);
			}
		}
	for (const [a, b, tall, wide] of YEWS.filter((y) => y[2] < 5)) {
		const [x, z] = toCity(a, b);
		const size = new Vector3(wide / 2, tall * 0.5, wide / 2);
		trees!.push(new Matrix4().compose(new Vector3(x, height(x, z) + tall * 0.5, z), still, size));
	}
	const leaves = weathered(new MeshStandardMaterial({ color: 0x4a4a22, roughness: 0.9 }), {
		colour: `diffuseColor.rgb *= (0.3 + 1.3 * cityNoise(vCity.xz * 0.9 + vCity.y * 1.3))
			* (0.6 + 0.8 * cityNoise(vCity.zx * 3.1 - vCity.y * 2.7));`
	});
	const wall = weathered(new MeshStandardMaterial({ color: 0xbfae90, roughness: 0.9 }), {});
	return [[lump, leaves, trees!] as const, [new BoxGeometry(1, 1, 1), wall, houses!] as const].map(
		([shape, skin, list]) => {
			const mesh = new InstancedMesh(shape, skin, list.length);
			list.forEach((m, i) => mesh.setMatrixAt(i, m));
			mesh.castShadow = true;
			mesh.frustumCulled = false;
			return mesh;
		}
	);
}

export class WiesnSolo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.12, 9000);
	readonly renderer: WebGLRenderer;
	private light: Light;
	private pipeline: Pipeline;
	private parts: Part[] = [];
	private height!: HeightAt;

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	async open(width: number, height: number, photos: boolean): Promise<void> {
		await openPeople();
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		this.pipeline.size(width, height, 1);
		const terrain = await load<HeightMeta>('/assets/terrain.bin');
		this.height = wiesnLand(heightField(terrain.meta, terrain.arrays.cm as Int16Array));
		if (photos) await loadPhotos(this.renderer, '/assets/materials/grown.bin');
		const { scene, renderer } = this;
		const kit = {
			...{ scene, renderer, height: this.height },
			pass: (pass: Parameters<Kit['pass']>[0]) => this.pipeline.join(pass)
		} as unknown as Kit;
		this.scene.add(land(this.height), ...around(this.height));
		this.pipeline.shade([], this.height);
		for (const part of [buildSky(kit), buildWiesn(kit) as Part]) {
			this.parts.push(part);
			this.scene.add(part.object);
		}
	}

	/** Eye and look in the field's own metres (a, height over the ground, b). */
	look(
		eye: V3,
		look: V3,
		fov: number,
		world: World,
		second: number,
		quality: Quality,
		fair: string
	) {
		const { camera, light, renderer } = this;
		const { hour, season, weather } = world;
		const over = ([a, y, b]: V3) => {
			const [x, z] = toCity(a, b);
			return new Vector3(x, this.height(x, z) + y, z);
		};
		fest.open = fair === 'on' ? true : fair === 'off' ? false : null;
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.copy(over(eye));
		const at = over(look);
		camera.lookAt(at);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		const began = performance.now();
		let stats = {};
		for (let i = 1; i >= 0; i--) {
			const frame: Frame = {
				...{ dt: 1 / 30, time: second - i / 30, camera, look: at, above: eye[1] },
				...{ sun: light.now, air, quality }
			};
			share(frame);
			for (const part of this.parts) part.update(frame);
			this.pipeline.render(frame);
			const { render, memory, programs } = renderer.info;
			stats = {
				...{ calls: render.calls, triangles: render.triangles, textures: memory.textures },
				...{ programs: programs?.length, ms: Math.round(performance.now() - began) }
			};
		}
		return { stats, picture: renderer.domElement.toDataURL('image/jpeg', 0.92) };
	}
	readonly free = atWiesn;
}

const solo = new WiesnSolo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: WiesnSolo }).solo = solo;
