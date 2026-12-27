// One famous building, or a few, where they stand in the city: on the real ground, between their
// neighbours as plain bodies, in the city's own light. The page behind film/landmark.ts.
import {
	ACESFilmicToneMapping,
	type BufferAttribute,
	Mesh,
	MeshStandardMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import { type HeightAt, type HeightMeta, heightField } from '../../city/height';
import { type Outline, readOutlines, Walls } from '../../city/outlines';
import { load } from '../../city/pack';
import type { World } from '../../film/types';
import { airFor } from '../air';

import { type Blocks, buildBlocks } from '../facades/blocks';
import type { Frame, Part, Quality } from '../part';
import type { Kit } from '../parts';
import { Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, weathered } from '../surface';
import { buildLandmarks } from '.';
import { MODELS } from './models';
import { bodiesOf, PATCHES } from './replaced';

type V3 = [number, number, number];

/** The land around a place, finer near by. */
function land(at: HeightAt, [x0, z0]: readonly [number, number]): Mesh {
	const shape = new PlaneGeometry(2, 2, 240, 240).rotateX(-Math.PI / 2);
	const p = shape.getAttribute('position') as BufferAttribute;
	const wide = (t: number) => 1600 * (0.15 * t + 0.85 * t ** 3);
	for (let i = 0; i < p.count; i++) {
		const [x, z] = [x0 + wide(p.getX(i)), z0 + wide(p.getZ(i))];
		p.setXYZ(i, x, at(x, z), z);
	}
	shape.computeVertexNormals();
	const paving = new MeshStandardMaterial({ color: 0x8b877e, roughness: 0.95 });
	const mesh = new Mesh(
		shape,
		weathered(paving, { colour: 'diffuseColor.rgb *= 0.75 + 0.4 * cityNoise(vCity.xz * 0.6);' })
	);
	mesh.receiveShadow = true;
	return mesh;
}

export class LandmarkSolo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.12, 9000);
	readonly renderer: WebGLRenderer;
	private light: Light;
	private pipeline: Pipeline;
	private parts: Part[] = [];
	private height: HeightAt = () => 0;

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	/** `names`: how the wanted models' names begin; all other famous buildings stay plain bodies. */
	async open(width: number, height: number, names: string[]): Promise<string> {
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const began = performance.now();
		const { scene, renderer } = this;
		const terrain = await load<HeightMeta>('/assets/terrain.bin');
		const { arrays } = await load('/assets/buildings.bin');
		this.height = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
		const list = readOutlines(arrays);
		const models = MODELS.filter((m) => names.some((n) => m.name.startsWith(n)));
		if (!models.length) throw new Error(`no such landmark; there are ${MODELS.map((m) => m.name)}`);
		const gone = this.replacedBy(
			models.map((m) => m.name),
			list
		);
		const blocks = buildBlocks(arrays, (i) => gone.has(i), this.height) as Blocks;
		// In the city the plain bodies of landmarks stand in for them until the faces show.
		for (const mesh of blocks.children[0]!.children.slice(blocks.geometries.length))
			mesh.visible = false;
		scene.add(blocks, land(this.height, models[0]!.at));
		const kit = {
			...{ scene, renderer, height: this.height, walls: new Walls(list) },
			pass: (pass: Parameters<Kit['pass']>[0]) => this.pipeline.join(pass)
		} as unknown as Kit;
		this.pipeline.shade([], this.height);
		for (const part of [buildSky(kit), buildLandmarks(kit, models)] as Part[]) {
			this.parts.push(part);
			scene.add(part.object);
		}
		return `${Math.round(performance.now() - began)} ms`;
	}

	private replacedBy(names: string[], list: readonly Outline[]): Set<number> {
		const patches = PATCHES.filter((p) => names.some((n) => n.startsWith(p.name)));
		return new Set(patches.flatMap((p) => bodiesOf(p.name, list).map((o) => o.i)));
	}

	/** Eye and look in the city's metres, x east and z south; y counts from the ground below each. */
	look(eye: V3, look: V3, fov: number, world: World, second: number, quality: Quality) {
		const { camera, light, renderer } = this;
		const { hour, season, weather } = world;
		const over = ([x, y, z]: V3) => new Vector3(x, this.height(x, z) + y, z);
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.copy(over(eye));
		const at = over(look);
		camera.lookAt(at);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		const step = (i: number, draw: boolean) => {
			const frame: Frame = {
				...{ dt: i > 1 ? 0 : 1 / 30, time: second - i / 30, camera, look: at, above: eye[1] },
				...{ sun: light.now, air, quality }
			};
			share(frame);
			for (const part of this.parts) part.update(frame);
			if (draw) this.pipeline.render(frame);
			const { render, memory } = renderer.info;
			return { calls: render.calls, triangles: render.triangles, textures: memory.textures };
		};
		// First everything is built; then one picture fills what the next leans on: light, shadows.
		step(3, false);
		step(1, true);
		const all = step(0, true);
		// Read in the same breath as it was drawn, before the browser clears it.
		const picture = renderer.domElement.toDataURL('image/jpeg', 0.93);
		const own = this.parts.at(-1)!.object.children.filter((o) => o.visible) as Mesh[];
		const ownTriangles = own.reduce((n, { geometry }) => n + geometry.index!.count / 3, 0);
		return { stats: { ...all, ownTriangles }, picture };
	}
}

const solo = new LandmarkSolo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: LandmarkSolo }).solo = solo;
