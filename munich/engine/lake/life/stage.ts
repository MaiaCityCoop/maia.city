// The page behind film/lakelife.ts: birds and people of the lake under the city's own sky and in
// its own picture steps, on a plain meadow or a plain sheet of water, for whoever works on them.
import {
	Color,
	Mesh,
	MeshStandardMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	Vector3,
	WebGLRenderer
} from 'three';
import type { World } from '../../../film/types';
import { airFor } from '../../air';
import type { Frame, Part } from '../../part';
import type { Kit } from '../../parts';
import { Pipeline } from '../../render/pipeline';
import { buildSky } from '../../sky';
import { Light } from '../../sky/light';
import { DAY, sunAt } from '../../sun';
import { share, weathered } from '../../surface';
import { Aviary } from './birds/aviary';
import { KINDS } from './birds/list';
import { Plumage } from './birds/painter';
import { POSES } from './birds/show';
import { newPose, type Spot } from './birds/skeleton';

type V3 = [number, number, number];
export type Look = { eye: V3; at: V3; fov: number; world: World; second: number };
/** One bird put somewhere to be looked at: kind, what it does, x, z, heading, fineness. */
export type Sitter = {
	kind: string;
	doing: string;
	x: number;
	z: number;
	turn: number;
	fine: number;
};

export class Stage {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(40, 16 / 9, 0.05, 6000);
	readonly renderer: WebGLRenderer;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private readonly parts: Part[] = [];
	private readonly plumage: Plumage;
	private readonly aviary: Aviary;

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.scene.background = new Color(0x9fb4c8);
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
		const kit = {
			scene: this.scene,
			renderer: this.renderer,
			height: () => 0,
			pass: (pass) => this.pipeline.join(pass)
		} as Partial<Kit> as Kit;
		const sky = buildSky(kit);
		this.parts.push(sky);
		this.scene.add(sky.object, meadow());
		this.plumage = new Plumage(this.renderer, KINDS);
		this.aviary = new Aviary(KINDS, { value: this.plumage.texture });
		this.aviary.object.name = 'people';
		this.scene.add(this.aviary.object);
	}

	size(width: number, height: number): void {
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		this.pipeline.size(width, height, 1);
	}

	look({ eye, at, fov, world, second }: Look, sitters: Sitter[]) {
		const { camera, light, renderer } = this;
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(...eye);
		const to = new Vector3(...at);
		camera.lookAt(to);
		camera.updateMatrixWorld();
		const air = airFor(
			world.season,
			world.weather,
			world.hour,
			sunAt(DAY[world.season], world.hour)
		);
		light.set(air);
		light.follow(camera, to);
		renderer.toneMappingExposure = light.exposure;
		const frame: Frame = {
			...{ dt: 0, time: second, camera, look: to, above: eye[1] },
			...{ sun: light.now, air, quality: 'high' }
		};
		share(frame);
		for (const part of this.parts) part.update(frame);
		this.pose(sitters, second);
		const start = performance.now();
		this.pipeline.render(frame);
		renderer.getContext().finish();
		const { render, memory } = renderer.info;
		return {
			...{ calls: render.calls, triangles: render.triangles, textures: memory.textures },
			...{ chunks: this.aviary.drawn.used, feathers: this.plumage.feathers },
			ms: Math.round(performance.now() - start)
		};
	}

	private pose(sitters: Sitter[], second: number): void {
		const { aviary } = this;
		const pose = newPose();
		aviary.begin();
		for (const s of sitters) {
			const kind = KINDS.findIndex((k) => k.name === s.kind);
			const spot: Spot = { x: s.x, y: 0, z: s.z, heading: (s.turn * Math.PI) / 180, size: 1 };
			(POSES[s.doing] ?? POSES.stand!)(pose, KINDS[kind]!, second);
			aviary.put(kind, pose, spot, s.fine as 0 | 1 | 2 | 3, true);
		}
		aviary.end();
	}

	triangles = () => this.aviary.triangles;
}

/** Short grass from a distance: only there to stand on and to throw its green up at the birds. */
function meadow(): Mesh {
	const material = weathered(new MeshStandardMaterial({ color: 0x5d7a35, roughness: 0.95 }), {
		colour: /* glsl */ `
			float blades = cityNoise(vCity.xz * 160.0) * 0.5 + cityNoise(vCity.xz * 61.0) * 0.5;
			diffuseColor.rgb *= (0.45 + 0.85 * blades) * (0.8 + 0.4 * cityNoise(vCity.xz * 1.7));`
	});
	const mesh = new Mesh(new PlaneGeometry(600, 600).rotateX(-Math.PI / 2), material);
	mesh.receiveShadow = true;
	return mesh;
}

if (typeof document !== 'undefined')
	(globalThis as unknown as { life: Stage }).life = new Stage(document.querySelector('canvas')!);
