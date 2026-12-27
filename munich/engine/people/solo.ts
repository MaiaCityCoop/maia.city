// People alone on a paved street under the city's own sky, light and film: the page for whoever
// builds here. It opens in seconds, where the whole city takes minutes.
import {
	ACESFilmicToneMapping,
	BoxGeometry,
	Group,
	type IUniform,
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
import type { World } from '../../film/types';
import { airFor } from '../air';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { type Pass, Pipeline } from '../render/pipeline';
import { buildSky } from '../sky';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share, weathered } from '../surface';
import { idleArms, type Person, SCENES, someone } from './crowd';
import { footShadows, Shown } from './far';
import { Library, table } from './library';
import { openPeople } from './measured';
import { bakePoses, ROWS, WIDTH } from './motion/clips';
import { Near, wear } from './near';
import { chance } from './random';
import { People } from './table';
import { lookOf, Wardrobe } from './wardrobe';

type V3 = [number, number, number];
export type View = { eye: V3; at: V3; fov: number; world: World; second: number };

/** Who is there: a row side by side, or a street with people coming and going. */
const LINEUPS: Record<string, (seed: number) => Person[]> = {
	row: (seed) =>
		Array.from({ length: 9 }, (_, i) =>
			someone((seed + i) * 7919, {
				x: (i - 4) * 0.8,
				z: 0,
				heading: Math.PI,
				doing: 'stand',
				arms: idleArms((seed + i) * 7919, 'stand'),
				rank: 0
			})
		),
	hands: (seed) =>
		['phone', 'photo', 'pockets', 'strap', 'phone', 'carry', 'push', 'pull'].map((arms, i) =>
			someone((seed + i) * 7919, {
				...{ x: (i - 3.5) * 0.85, z: 0, heading: Math.PI + (i % 3) * 0.5, arms, rank: 0 },
				...{ doing: i % 2 ? 'walk1' : 'stand', kind: arms === 'push' ? 'pram' : 'adult' }
			})
		),
	seated: (seed) =>
		['sit', 'dine', 'rest', 'talk', 'dine', 'sit'].map((doing, i) =>
			someone((seed + i) * 7919, {
				...{ x: (i - 2.5) * 0.95, z: 0, heading: Math.PI - 0.4 + (i % 3) * 0.4, doing, rank: 0 },
				seated: doing !== 'talk'
			})
		),
	backs: (seed) =>
		Array.from({ length: 9 }, (_, i) =>
			someone((seed + i) * 7919, { x: (i - 4) * 0.8, z: 0, heading: 0.3, doing: 'walk1', rank: 0 })
		),
	street: (seed) =>
		Array.from({ length: 60 }, (_, i) => {
			const own = (seed + i) * 7919;
			const [a, b, c] = [chance(own, 201), chance(own, 202), chance(own, 203)];
			const comes = a < 0.55;
			const z = -2.6 - i * 0.62 - b;
			const x = (chance(own, 204) - 0.5) * Math.min(4 - z * 0.9, 17);
			const kind = c > 0.93 ? 'child' : 'adult';
			const still = c < 0.14;
			return someone(own, {
				...{ x, z, kind, rank: 0, heading: (comes ? Math.PI : 0) + (b - 0.5) * 0.3 },
				...(still
					? { doing: b < 0.5 ? 'talk' : 'stand', arms: b < 0.5 ? '' : idleArms(own, 'stand') }
					: { doing: `walk${i % 3}`, place: 'shop' })
			} as Partial<Person>);
		})
};

function ground(): Group {
	const g = new Group();
	const paving = weathered(new MeshStandardMaterial({ color: 0x9a958d, roughness: 0.92 }), {
		colour: /* glsl */ `
		vec2 slab = vCity.xz / vec2(0.62, 0.42);
		slab.x += 0.5 * step(1.0, mod(floor(slab.y), 2.0));
		vec2 rim = abs(fract(slab) - 0.5);
		float joint = smoothstep(0.485, 0.497, max(rim.x, rim.y));
		diffuseColor.rgb *= (0.86 + 0.22 * cityHash(floor(slab))) * (1.0 - 0.45 * joint)
			* (0.85 + 0.3 * cityNoise(vCity.xz * 5.0));`
	});
	const floor = new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), paving);
	floor.receiveShadow = true;
	const plaster = weathered(new MeshStandardMaterial({ color: 0xcfc4b2, roughness: 0.95 }), {
		colour: /* glsl */ `
		vec2 bay = vec2(vCity.z + vCity.x, vCity.y) / vec2(3.2, 3.6);
		vec2 in_ = abs(fract(bay) - vec2(0.5, 0.52));
		float glass = step(max(in_.x / 0.2, in_.y / 0.29), 1.0);
		diffuseColor.rgb = mix(diffuseColor.rgb * (0.9 + 0.2 * cityNoise(vCity.zy * 2.0)), vec3(0.05, 0.06, 0.07), glass);`
	});
	for (const [x, z, w, d] of [
		[-15, -30, 8, 90],
		[16, -34, 8, 80],
		[0, -86, 60, 8]
	] as const) {
		const house = new Mesh(new BoxGeometry(w, 15, d), plaster);
		house.position.set(x, 7.5, z);
		house.castShadow = house.receiveShadow = true;
		g.add(house);
	}
	g.add(floor);
	return g;
}

export class PeopleSolo {
	private readonly scene = new Scene();
	private readonly camera = new PerspectiveCamera(50, 16 / 9, 0.1, 9000);
	private readonly renderer: WebGLRenderer;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private readonly library = new Library();
	private wardrobe!: Wardrobe;
	private readonly crowd = new Float32Array(SCENES.length).fill(1);
	private sky?: Part;
	private near?: Near;
	private shown?: Shown;
	private people?: People;
	private list: Person[] = [];
	private uniforms: Record<string, IUniform> = {};

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
		this.scene.add(ground());
	}

	async open(width: number, height: number): Promise<void> {
		await openPeople();
		this.wardrobe = new Wardrobe(this.library);
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const { scene, renderer } = this;
		const kit = { scene, renderer, height: () => 0, pass: (p: Pass) => this.pipeline.join(p) };
		this.sky = buildSky(kit as unknown as Kit) as Part;
		scene.add(this.sky.object);
	}

	/** Brings other people on the stage. */
	cast(lineup: string, seed: number, season: World['season']): void {
		this.list = LINEUPS[lineup]!(seed);
		this.people = new People(this.list, { at: [], loops: [] }, () => 0);
		const looks = this.list.map((p) => lookOf(p, season));
		looks.forEach((look, i) => this.people!.dress(i, look, 0, 0));
		this.uniforms = {
			uLibrary: { value: this.library.texture() },
			uPeople: { value: this.people.texture },
			uWays: { value: this.people.ways },
			uPoses: { value: table(bakePoses(), WIDTH, ROWS) },
			uRain: { value: 0 },
			uCrowd: { value: this.crowd },
			uEye: { value: new Vector3() }
		};
		if (this.near) this.scene.remove(this.near.object);
		const outfits = wear(looks, looks.length, this.wardrobe);
		const { library, wardrobe, uniforms } = this;
		this.near = new Near(this.people, library, outfits, uniforms, wardrobe.id('umbrella'));
		this.shown = new Shown(this.people);
		this.near.object.add(footShadows(this.shown, uniforms));
		this.scene.add(this.near.object);
	}

	look({ eye, at, fov, world, second }: View) {
		const { camera, light, renderer } = this;
		const { hour, season, weather } = world;
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(...eye);
		const look = new Vector3(...at);
		camera.lookAt(look);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, look);
		renderer.toneMappingExposure = light.exposure;
		let stats = {};
		// The first picture fills what the second leans on: the sky's light and the shadows.
		for (let i = 1; i >= 0; i--) {
			const frame: Frame = {
				...{ dt: 1 / 30, time: second - i / 30, camera, look, above: eye[1] },
				...{ sun: light.now, air, quality: 'high' as const }
			};
			share(frame);
			this.sky!.update(frame);
			this.uniforms.uRain!.value = air.rain;
			this.near!.update(frame, this.crowd, air.rain);
			this.shown!.update(frame, this.crowd);
			this.pipeline.render(frame);
			const { bodies, shadows } = this.near!;
			stats = { people: this.list.length, bodies: bodies.used * 32, shadows: shadows.used * 32 };
		}
		return { stats, picture: renderer.domElement.toDataURL('image/jpeg', 0.94) };
	}
}

const canvas = globalThis.document?.querySelector('canvas');
if (canvas) (globalThis as unknown as { solo: PeopleSolo }).solo = new PeopleSolo(canvas);
