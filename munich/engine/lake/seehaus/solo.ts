// The Seehaus and its beer garden with nothing around them but sky, a plain sheet of water and
// lumps of green for the wood across it: the page behind film/seehaus.ts, for whoever builds here. The whole lake is
// film/lake.ts.
import {
	ACESFilmicToneMapping,
	BufferAttribute,
	BufferGeometry,
	Group,
	IcosahedronGeometry,
	InstancedMesh,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	type ShaderMaterial,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import type { World } from '../../../film/types';
import { airFor } from '../../air';
import { loadPhotos, material } from '../../materials';
import type { Frame, Part, Quality } from '../../part';
import type { Kit } from '../../parts';
import { growAll } from '../../plants';
import { attributesOf, Stand, type Standing } from '../../plants/stand';
import { dress } from '../../plants/model';
import { chance, HABIT, SPECIES } from '../../plants/species';
import { type Pass, Pipeline } from '../../render/pipeline';
import { buildSky } from '../../sky';
import { Light } from '../../sky/light';
import { DAY, sunAt } from '../../sun';
import { share, weathered } from '../../surface';
import { LAKE_PARTS, type LakeKit } from '../parts';
import { groundAt, LEVEL, toBank, TREES } from '../place';
import { loadPlan } from '../shore/plan';
import { drawLeaves } from '../../plants/leaves';
import { plants } from '../../plants/shade';
import { buildSeehaus } from '.';
import { SEEHAUS_TREES } from './trees';
import { openPeople } from '../../people/measured';

type V3 = [number, number, number];

/** The land around, four metres from point to point. */
function land(): Mesh {
	const [x0, z0, x1, z1, step] = [1400, -2800, 1900, -2252, 4];
	const [w, h] = [(x1 - x0) / step + 1, (z1 - z0) / step + 1];
	const at = new Float32Array(w * h * 3);
	const index: number[] = [];
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const [x, z] = [x0 + i * step, z0 + j * step];
			at.set([x, groundAt(x, z) - 0.06, z], (j * w + i) * 3);
			if (!i || !j) continue;
			const a = j * w + i;
			index.push(a - w - 1, a - 1, a, a - w - 1, a, a - w);
		}
	const shape = new BufferGeometry();
	shape.setAttribute('position', new BufferAttribute(at, 3));
	shape.setIndex(index);
	shape.computeVertexNormals();
	const mesh = new Mesh(shape, material('lawn'));
	mesh.receiveShadow = true;
	return mesh;
}

function lake(): Mesh {
	const mesh = new Mesh(
		new PlaneGeometry(900, 900).rotateX(-Math.PI / 2),
		new MeshStandardMaterial({ color: 0x0b1712, roughness: 0.06 })
	);
	mesh.position.set(1500, LEVEL, -2450);
	return mesh;
}

/** The wood across the water as lumps of green: enough to see garden and guests before it. */
function farWood(): InstancedMesh {
	const near = SEEHAUS_TREES[0]!;
	const trees = TREES.filter(
		(t) => toBank(t.x, t.z) < 26 && Math.hypot(t.x - near.x, t.z - near.z) > 70
	);
	const lump = new IcosahedronGeometry(1, 3);
	const at = lump.getAttribute('position');
	const p = new Vector3();
	for (let i = 0; i < at.count; i++) {
		p.fromBufferAttribute(at, i);
		const bump =
			Math.sin(p.x * 7 + p.y * 3) * Math.sin(p.z * 8 - p.y * 5) * Math.sin(p.y * 9 + p.x * 4);
		p.multiplyScalar(0.92 + bump * 0.22);
		at.setXYZ(i, p.x, p.y, p.z);
	}
	lump.computeVertexNormals();
	const leaves = weathered(new MeshStandardMaterial({ color: 0x33452a, roughness: 0.9 }), {
		colour: `diffuseColor.rgb *= (0.35 + 1.3 * cityNoise(vCity.xz * 0.9 + vCity.y * 1.3))
			* (0.6 + 0.8 * cityNoise(vCity.zx * 3.1 - vCity.y * 2.7)) * (0.3 + 0.7 * smoothstep(-0.9, 0.7, vUpward.y));`
	});
	const mesh = new InstancedMesh(lump, leaves, trees.length);
	const m = new Matrix4();
	trees.forEach((t, i) => {
		m.makeScale(t.wide * 0.55, t.tall * 0.48, t.wide * 0.55);
		mesh.setMatrixAt(i, m.setPosition(t.x, groundAt(t.x, t.z) + t.tall * 0.52, t.z));
	});
	mesh.frustumCulled = false;
	return mesh;
}

/** The trees of the garden, each with a model of its kind. */
function ours(first: number[]): Standing[] {
	return SEEHAUS_TREES.map((t) => {
		const s = SPECIES.indexOf(t.kind);
		return {
			x: t.x,
			y: groundAt(t.x, t.z) - 0.12,
			z: t.z,
			turn: chance(t.x, t.z + 1) * Math.PI * 2,
			model: first[s]! + Math.floor(chance(t.z, t.x) * HABIT[t.kind].models),
			tall: t.tall,
			wide: t.wide
		};
	});
}

/** The haze paints open country over the rim of the city's map, and the lake lies on that rim. */
function keepRim(pass: Pass): Pass {
	const { material: paint } = pass as unknown as { material?: ShaderMaterial };
	if (paint?.fragmentShader.includes('if (rim > 0.0)'))
		paint.fragmentShader = paint.fragmentShader.replace('if (rim > 0.0)', 'if (false)');
	return pass;
}

export class SeehausSolo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.12, 9000);
	readonly renderer: WebGLRenderer;
	private light: Light;
	private pipeline: Pipeline;
	private parts: Part[] = [];
	private around = new Group();
	private season = '';
	private wear: (season: World['season']) => void = () => {};
	private stand?: Stand;

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	/**
	 * `real` names what of the lake is built as it is there (ground, water, trees); the rest stands
	 * in as something plain and quick. `without` leaves out parts of the garden.
	 */
	async open(
		...[width, height, real, without, photos]: [number, number, string[], string[], boolean]
	): Promise<string> {
		await openPeople();
		const wood = real.includes('trees');
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const { scene, renderer } = this;
		const kit = {
			...{ scene, renderer, height: groundAt },
			pass: (pass: Parameters<Kit['pass']>[0]) => this.pipeline.join(keepRim(pass))
		} as unknown as Kit;
		const took: string[] = [];
		let last = performance.now();
		const lap = (name: string) => {
			took.push(`${name} ${Math.round(performance.now() - last)}`);
			last = performance.now();
		};
		if (photos) await loadPhotos(renderer, '/assets/materials/grown.bin');
		lap('photos');
		this.join(buildSky(kit));
		lap('sky');
		if (!real.includes('ground')) this.around.add(land());
		if (!real.includes('water')) this.around.add(lake());
		if (!wood) this.around.add(farWood());
		for (const { name, build } of LAKE_PARTS)
			if (real.includes(name))
				this.join(await build({ ...kit, plan: await loadPlan('/assets/lake.bin') } as LakeKit));
		lap('lake');
		this.pipeline.shade(wood ? TREES : SEEHAUS_TREES, groundAt);
		if (!wood) this.plant();
		scene.add(this.around);
		lap('trees');
		this.join(buildSeehaus(kit, without));
		lap('seehaus');
		return took.join(', ');
	}

	/** The garden's own trees alone, each a model of its kind. */
	private plant(): void {
		const { models, first } = growAll();
		const attributes = models.map(attributesOf);
		plants.uLeaves.value = drawLeaves(4);
		this.stand = new Stand(ours(first), models, attributes, false);
		this.around.add(this.stand.group);
		this.wear = (season) => {
			models.forEach((m, i) => {
				dress(m, season);
				attributes[i]![3]!.needsUpdate = attributes[i]![4]!.needsUpdate = true;
			});
			this.stand?.season(season);
		};
	}

	private join(part: Part): void {
		this.parts.push(part);
		this.scene.add(part.object);
	}

	/** Milliseconds since `start` once everything asked for is drawn: reading a point waits for it. */
	private settled(start: number): number {
		const gl = this.renderer.getContext();
		gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
		const lap = Math.round(performance.now() - start);
		console.log(`drawn after ${lap} ms, ${this.renderer.info.programs?.length} programs`);
		return lap;
	}

	/** Heights of eye and look are over the ground, or over the water where there is some. */
	look(eye: V3, look: V3, fov: number, world: World, second: number, quality: Quality) {
		const { camera, light, renderer } = this;
		const { hour, season, weather } = world;
		const over = ([x, y, z]: V3) => new Vector3(x, Math.max(groundAt(x, z), LEVEL) + y, z);
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.copy(over(eye));
		const at = over(look);
		camera.lookAt(at);
		const start = performance.now();
		if (this.season !== season) this.wear(season);
		this.season = season;
		const laps = [this.settled(start)];
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		let stats = {};
		// The first picture only fills what later ones lean on: the sky's light, the shadows.
		for (let i = 1; i >= 0; i--) {
			const frame: Frame = {
				...{ dt: 1 / 30, time: second - i / 30, camera, look: at, above: eye[1] },
				...{ sun: light.now, air, quality }
			};
			share(frame);
			this.stand?.update(frame);
			for (const part of this.parts) part.update(frame);
			this.pipeline.render(frame);
			laps.push(this.settled(start));
			const { render, memory } = renderer.info;
			const { calls, triangles } = render;
			stats = { calls, triangles, textures: memory.textures, laps };
		}
		// Read in the same breath as it was drawn, before the browser clears it.
		const picture = renderer.domElement.toDataURL('image/jpeg', 0.93);
		return { stats, picture };
	}
}

const solo = new SeehausSolo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: SeehausSolo }).solo = solo;
