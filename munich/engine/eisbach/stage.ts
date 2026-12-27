// The Eisbach wave with nothing of the city around it: the real sun, sky, haze, shadows and film.
// Whatever is not built yet is stood in for by plain shapes from plan.ts, so that cameras and
// neighbours can be judged from the first minute. The page behind film/eisbach.ts.
import {
	ACESFilmicToneMapping,
	BufferAttribute,
	BufferGeometry,
	Group,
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
import type { Frame, Part, Quality } from '../part';
import type { Kit } from '../parts';
import { type Pass, Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, weathered } from '../surface';
import { answer } from '../water/surface';
import { buildEisbach } from '.';
import {
	BRIDGE,
	bridgeZ,
	eastAt,
	here,
	inPlace,
	landAt,
	STRETCH,
	SURFACE_GLSL,
	surfaceAt,
	westAt,
	ZERO
} from './plan';
import { openPeople } from '../people/measured';

type V3 = readonly [number, number, number];
/** Frames drawn before a picture is taken: the sky's light needs that many to arrive. */
const WARM = 8;

/** A sheet of points over a grid of the plan; `at` gives the height or null for a hole. */
function sheet(box: V3 | readonly number[], step: number, at: (x: number, z: number) => number) {
	const [x0, x1, z0, z1] = box as readonly [number, number, number, number];
	const [n, m] = [Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)];
	const points = new Float32Array((n + 1) * (m + 1) * 3);
	const faces: number[] = [];
	for (let j = 0, o = 0; j <= m; j++)
		for (let i = 0; i <= n; i++) {
			const [x, z] = [x0 + i * step, z0 + j * step];
			points[o++] = x;
			points[o++] = at(x, z);
			points[o++] = z;
			if (i === n || j === m) continue;
			const a = j * (n + 1) + i;
			faces.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
		}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(points, 3));
	g.setIndex(faces);
	g.computeVertexNormals();
	return g;
}

/** Land, walls and the bridge's face in one plain brown and grey, only to be measured against. */
function plainPlace(): Group {
	const group = new Group();
	const earth = weathered(new MeshStandardMaterial({ color: 0x4a4030, roughness: 1 }));
	const stone = weathered(new MeshStandardMaterial({ color: 0x5a574a, roughness: 0.95 }));
	const dry = (x: number, z: number) => (inPlace(x, z) ? ZERO - 1.6 : landAt(x, z));
	const add = (g: BufferGeometry, material: MeshStandardMaterial) => {
		const mesh = new Mesh(g, material);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		group.add(mesh);
	};
	add(sheet([870, 950, -745, -625], 0.4, dry), earth);
	add(
		sheet([-8100, 9900, -9700, 8300], 300, () => ZERO - 0.4),
		earth
	);
	const face = sheet([894.8, 920.4, 0, 6], 0.2, () => 0);
	const at = face.getAttribute('position');
	for (let i = 0; i < at.count; i++) {
		const [x, up] = [at.getX(i), at.getZ(i)];
		const [a, b] = BRIDGE.mouth;
		const inside = x > a && x < b ? Math.sin(((x - a) / (b - a)) * Math.PI) ** 0.5 : 0;
		const low = inside * BRIDGE.crown;
		at.setXYZ(i, x, ZERO + low + (up / 6) * (BRIDGE.top - low), bridgeZ(x));
	}
	face.computeVertexNormals();
	add(face, stone);
	return group;
}

/** The shape of the water from the card's own twin: dark, and white where there is foam. */
function plainWater(): Mesh {
	const material = weathered(new MeshStandardMaterial({ roughness: 0.08 }), {
		snow: false,
		head: SURFACE_GLSL,
		colour: `vec4 plain_ = eisbachSurface(vCity.xz);
			diffuseColor.rgb = mix(vec3(0.03, 0.045, 0.022), vec3(0.75), plain_.y);`,
		rough: 'roughnessFactor = mix(0.08, 0.9, plain_.y);'
	});
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\nuniform float uTime;\n${SURFACE_GLSL}`)
			.replace(
				'#include <beginnormal_vertex>',
				`float high_ = eisbachSurface(position.xz).x;
				vec3 objectNormal = normalize(vec3(
					high_ - eisbachSurface(position.xz + vec2(0.12, 0.0)).x, 0.12,
					high_ - eisbachSurface(position.xz + vec2(0.0, 0.12)).x));`
			)
			.replace(
				'#include <begin_vertex>',
				`vec3 transformed = vec3(position.x, ${ZERO.toFixed(3)} + high_, position.z);`
			);
	};
	const g = sheet([0, 1, STRETCH.north, STRETCH.south + 4], 0.125, () => ZERO);
	const at = g.getAttribute('position');
	for (let i = 0; i < at.count; i++) {
		const z = at.getZ(i);
		at.setX(i, westAt(z) + at.getX(i) * (eastAt(z) - westAt(z)));
	}
	const mesh = new Mesh(g, material);
	mesh.receiveShadow = true;
	mesh.frustumCulled = false;
	return mesh;
}

export class EisbachStage {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.1, 9000);
	readonly renderer: WebGLRenderer;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private parts: Part[] = [];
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

	/** Builds the parts named in `only` (all without it); returns their milliseconds. */
	async open(only?: string[]): Promise<Record<string, number>> {
		await openPeople();
		const { scene, renderer } = this;
		const took: Record<string, number> = {};
		const pass = (p: Pass) => this.pipeline.join(p);
		const kit = { scene, renderer, pass, height: landAt };
		const spot = here();
		answer((x, z, time, out = spot) => {
			const found = surfaceAt(x, z, time);
			if (!found) return null;
			const { level, depth, flowX, flowZ, up } = found;
			[out.up[0], out.up[1], out.up[2]] = up;
			return Object.assign(out, { level, depth, flowX, flowZ });
		});
		let start = performance.now();
		const lap = (name: string) => {
			took[name] = Math.round(performance.now() - start);
			start = performance.now();
		};
		this.parts = [await buildSky(kit as unknown as Kit)];
		lap('sky');
		const built = new Set<string>();
		for (const name of only ?? ['place', 'people', 'water']) {
			for (const [made, part] of await buildEisbach(kit, [name])) {
				this.parts.push(part);
				built.add(made);
			}
			lap(name);
		}
		scene.add(...this.parts.map((p) => p.object));
		if (!built.has('place')) scene.add(plainPlace());
		if (!built.has('water')) scene.add(plainWater());
		return took;
	}

	size(width: number, height: number): void {
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
	}

	/** Eye and look: x, metres over the stream (ZERO of plan.ts), z. */
	look(eye: V3, look: V3, fov: number, world: World, second: number, quality: Quality = 'medium') {
		const { camera, light, renderer, at } = this;
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(eye[0], ZERO + eye[1], eye[2]);
		camera.lookAt(at.set(look[0], ZERO + look[1], look[2]));
		const { hour, season, weather } = world;
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		const above = Math.max(camera.position.y - landAt(eye[0], eye[2]), 0.5);
		const start = performance.now();
		let script = 0;
		for (let i = WARM; i >= 0; i--) {
			const [time, dt] = [second - i / 30, i === WARM ? 0 : 1 / 30];
			const frame: Frame = { dt, time, camera, look: at, above, sun: light.now, air, quality };
			share(frame);
			const from = performance.now();
			for (const part of this.parts) part.update(frame);
			script = performance.now() - from;
			this.pipeline.render(frame);
		}
		renderer.getContext().finish();
		const { render, memory } = renderer.info;
		return {
			calls: render.calls,
			triangles: render.triangles,
			textures: memory.textures,
			script: Math.round(script * 10) / 10,
			ms: Math.round(performance.now() - start)
		};
	}
}

const canvas = document.querySelector('canvas');
if (canvas) (globalThis as unknown as { eisbach: EisbachStage }).eisbach = new EisbachStage(canvas);
