// A meadow with nothing around it but the real sun, sky and picture steps, for whoever works on the
// grass. The page behind film/meadow.ts. It has one of everything grass must cope with: a mown
// lawn, a park meadow with a trodden path, a gravel path, a strip of wild flowers, a wet bank,
// old trees.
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
import type { World } from '../../film/types';
import { airFor } from '../air';
import { loadPhotos } from '../materials';
import type { Frame, Part, Quality } from '../part';
import { growAll } from '../plants';
import { drawLeaves } from '../plants/leaves';
import { dress } from '../plants/model';
import { plants } from '../plants/shade';
import { chance, HABIT, SPECIES } from '../plants/species';
import { attributesOf, Stand } from '../plants/stand';
import { Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, weathered } from '../surface';
import { bare, buildMeadow, type GreenAt, type Meadow } from './index';
import { overdraw } from './overdraw';

type V3 = [number, number, number];
/** Far from zero, as the real lawns are, so that trembling numbers show here too. */
export const AT = { x: 1600, z: -1300 };
const TREES: [number, number, number][] = [
	[-14, -22, 0],
	[-27, -34, 3],
	[12, -46, 1],
	[34, -40, 0],
	[-44, -12, 2],
	[-8, 26, 0],
	[25, 24, 4]
];

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const height = (x: number, z: number) => {
	const [a, b] = [x - AT.x, z - AT.z];
	const hills = 0.5 * Math.sin(a / 31) * Math.cos(b / 23) + 0.12 * Math.sin(a / 6.3 + b / 9);
	return hills - 1.1 * smooth(48, 62, a);
};
/** Metres from a trodden way that winds across the meadow. */
const trail = (a: number, b: number) => Math.abs(a - 3 - 7 * Math.sin(b / 21) - b * 0.12);

const green: GreenAt = (x, z, out) => {
	const [a, b] = [x - AT.x, z - AT.z];
	bare(out);
	const path = Math.abs(b + 9 + 2 * Math.sin(a / 19)) - 1.3;
	out.edge = Math.min(path, 58 - a);
	out.meadow = smooth(-18, -16.5, a) * smooth(22, 20, a);
	out.flowers = a > -16 && a < 40 && b < -15 && b > -19 ? 1 : 0;
	out.bank = smooth(50, 54, a);
	out.damp = smooth(44, 58, a);
	if (a < -18) out.mow = 0.3;
	out.wear = Math.max(0.62 * smooth(1.1, 0.1, trail(a, b)), 0.42 * smooth(1.6, 0, path));
	for (const [tx, tz] of TREES) {
		const off = Math.hypot(a - tx, b - tz);
		out.shade = Math.max(out.shade, smooth(6.5, 0.5, off));
	}
	return out;
};

function ground(): BufferGeometry {
	const n = 300;
	const reach = 260;
	const at: number[] = [];
	const index: number[] = [];
	// Points stand close together near the middle and far apart at the rim.
	const to = (i: number) => {
		const t = (i / n) * 2 - 1;
		return reach * (0.25 * t + 0.75 * t ** 3);
	};
	for (let j = 0; j <= n; j++)
		for (let i = 0; i <= n; i++) {
			const [x, z] = [AT.x + to(i), AT.z + to(j)];
			at.push(x, height(x, z), z);
			const k = j * (n + 1) + i;
			if (i < n && j < n) index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
		}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	geometry.setIndex(index);
	geometry.computeVertexNormals();
	return geometry;
}

function trees() {
	plants.uLeaves.value = drawLeaves(4);
	const { models, first } = growAll();
	const standing = TREES.map(([a, b, s], i) => {
		const [x, z] = [AT.x + a, AT.z + b];
		const kinds = HABIT[SPECIES[s]!].models;
		return {
			...{ x, z, y: height(x, z) - 0.12, turn: chance(x, z) * 6 },
			model: first[s]! + (i % kinds),
			...{ tall: 13 + (i % 3) * 4, wide: 9 + (i % 2) * 3 }
		};
	});
	const stand = new Stand(standing, models, models.map(attributesOf), false);
	stand.group.name = 'trees';
	return { stand, models };
}

export class Solo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(42, 16 / 9, 0.1, 9000);
	readonly renderer: WebGLRenderer;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private readonly meadow: Meadow;
	private trees?: ReturnType<typeof trees>;
	private sky?: Part;
	private floor: Mesh;
	private worn = '';

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
		this.meadow = buildMeadow({ green, height });
		const gravel = weathered(new MeshStandardMaterial({ color: 0x8f8470, roughness: 0.95 }));
		this.floor = new Mesh(ground(), this.meadow.onGreen(gravel));
		this.floor.receiveShadow = true;
		this.floor.name = 'map';
		this.scene.add(this.floor, this.meadow.object);
	}

	async open(width: number, height_: number, planted: boolean, photos: boolean): Promise<void> {
		if (planted) {
			this.trees = trees();
			this.scene.add(this.trees.stand.group);
		}
		this.camera.aspect = width / height_;
		this.pipeline.size(width, height_, 1);
		await loadPhotos(this.renderer, photos ? '/assets/materials/grown.bin' : '/assets/none.bin');
		const { scene, renderer } = this;
		const kit = { scene, renderer, height, pass: this.pipeline.join.bind(this.pipeline) };
		this.sky = buildSky(kit as unknown as Parameters<typeof buildSky>[0]);
		this.scene.add(this.sky.object);
	}

	/** Eye and look: metres from the meadow's middle, heights over the ground there. */
	look(eye: V3, at: V3, fov: number, world: World, second: number, quality: Quality, what = 'all') {
		const { camera, light, renderer } = this;
		const { hour, season, weather } = world;
		const stand = ([a, y, b]: V3) => {
			const [x, z] = [AT.x + a, AT.z + b];
			return new Vector3(x, y + height(x, z), z);
		};
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.copy(stand(eye));
		const look = stand(at);
		camera.lookAt(look);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, look);
		if (this.worn !== season) {
			this.worn = season;
			for (const m of this.trees?.models ?? []) dress(m, season);
		}
		renderer.toneMappingExposure = light.exposure;
		const start = performance.now();
		const frame: Frame = {
			...{ dt: 0, time: second, camera, look, above: eye[1], sun: light.now, air, quality }
		};
		share(frame);
		this.trees?.stand.update(frame);
		this.meadow.update(frame);
		this.meadow.object.visible = what !== 'ground';
		this.sky?.update(frame);
		const counting = what === 'overdraw';
		if (!counting) this.pipeline.render(frame);
		renderer.getContext().finish();
		const { render, memory } = renderer.info;
		const { calls, triangles } = render;
		const counted = counting ? this.overdraw() : undefined;
		return {
			calls,
			triangles,
			textures: memory.textures,
			...this.meadow.laid(),
			ms: Math.round(performance.now() - start),
			...counted
		};
	}

	/** Fragments on a pixel, and those that are not hidden when their turn comes. */
	private overdraw() {
		const { width, height } = this.renderer.domElement;
		const count = (hidden: boolean) =>
			overdraw(this.renderer, this.meadow.object, this.camera, [width, height], hidden);
		return { painted: count(true), shaded: count(false) };
	}
}

const solo = new Solo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: Solo }).solo = solo;
