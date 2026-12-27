// One festival hall alone, with a strip of street before its doors and the real sky over it: the
// page behind film/tent.ts, for whoever builds or fills a hall. It opens in a few seconds.
import {
	ACESFilmicToneMapping,
	BoxGeometry,
	Group,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import type { World } from '../../../film/types';
import { airFor } from '../../air';
import type { Frame, Part, Quality } from '../../part';
import type { Kit } from '../../parts';
import { openPeople } from '../../people/measured';
import { Pipeline } from '../../render/pipeline';
import { buildSky } from '../../sky';
import { Light } from '../../sky/light';
import { DAY, sunAt } from '../../sun';
import { share, weathered } from '../../surface';
import { stand } from '../layout';
import { party, fairSkin } from '../look/skin';
import { signs } from '../look/signs';
import { Yard } from '../look/yard';
import { CROSSING, SETBACK, type Tent, TENTS, TURN } from '../site';
import { bigTent } from '../tents/tent';
import { Halls, type Peopled } from '.';

type V3 = [number, number, number];
/** Where a tent stands, in the field's own metres. */
const standing = ({ side, b }: Tent, y = 0) => stand(side * SETBACK, y, b, side > 0 ? Math.PI : 0);
/** Whoever fills the halls sets this before `open`, or passes a module of their own to the runner. */
export const guests: { make?: Peopled } = {};

export class HallSolo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(60, 16 / 9, 0.12, 9000);
	readonly renderer: WebGLRenderer;
	halls!: Halls;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private readonly field = new Group();
	private sky?: Part;
	private tent?: Tent;
	private outside = true;
	/** What stands in the street now. */
	private readonly stood: Object3D[] = [];

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	/** Opens the hall whose name begins with `name`; `outside` false leaves the tent's canvas out. */
	open(name: string, width: number, height: number, outside = true): string {
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		this.pipeline.size(width, height, 1);
		const { scene, renderer, field } = this;
		const move = new Matrix4().makeRotationY(-TURN).setPosition(CROSSING[0], 0, CROSSING[1]);
		field.applyMatrix4(move);
		field.updateMatrixWorld(true);
		scene.add(field);
		const kit = {
			...{ scene, renderer, height: () => 0 },
			pass: (pass: Parameters<Kit['pass']>[0]) => this.pipeline.join(pass)
		} as unknown as Kit;
		this.pipeline.shade([], () => 0);
		this.sky = buildSky(kit);
		scene.add(this.sky.object);
		this.outside = outside;
		this.halls = new Halls(renderer, () => 0, guests.make);
		field.add(this.halls.object);
		return this.turnTo(name);
	}

	/** Goes to the hall whose name holds `name`, with a street of its own before it. */
	private turnTo(name: string): string {
		const tent = TENTS.find((t) => t.name.toLowerCase().includes(name.toLowerCase())) ?? TENTS[0]!;
		if (tent === this.tent) return tent.name;
		this.tent = tent;
		for (const thing of this.stood) this.field.remove(thing);
		this.stood.length = 0;
		this.street(this.outside);
		return tent.name;
	}

	/** Asphalt, the tent from outside and a row of pale booths across the way. */
	private street(outside: boolean): void {
		const tent = this.tent!;
		const { side, b } = tent;
		const put = (size: V3, at: V3, hue: number) => {
			const skin = weathered(new MeshStandardMaterial({ color: hue, roughness: 0.9 }), {});
			const mesh = new Mesh(new BoxGeometry(...size), skin);
			mesh.position.set(...at);
			mesh.castShadow = mesh.receiveShadow = true;
			this.stood.push(mesh);
		};
		put([400, 1, 400], [side * 60, -0.5, b], 0x77726a);
		for (let i = -4; i <= 4; i++)
			put(
				[8, 6 + (i % 3), 13],
				[-side * 22, 3, b + i * 15],
				[0xb8493a, 0xd8c9a0, 0x4a6d8c][(i + 6) % 3]!
			);
		this.field.add(...this.stood);
		if (!outside) return;
		party.uSigns.value = signs();
		party.uParty.value = 1;
		const yard = new Yard();
		const kind = yard.kind({ shape: bigTent(tent, true), until: 1e6 });
		yard.put(kind, standing(tent));
		const canvas = yard.build(fairSkin(), 'tent');
		this.stood.push(canvas);
		this.field.add(canvas);
	}

	/** Eye and look in the hall's own metres: x across, y up, z = 0 at the doors, minus inwards. */
	look(
		hall: string,
		eye: V3,
		look: V3,
		fov: number,
		world: World,
		second: number,
		quality: Quality
	) {
		this.turnTo(hall);
		const tent = this.tent!;
		const { camera, light, renderer, field } = this;
		const { hour, season, weather } = world;
		const own = new Matrix4().multiplyMatrices(field.matrixWorld, standing(tent));
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(...eye).applyMatrix4(own);
		const to = new Vector3(...look).applyMatrix4(own);
		camera.lookAt(to);
		camera.updateMatrixWorld();
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, to);
		renderer.toneMappingExposure = light.exposure;
		const began = performance.now();
		let stats = {};
		for (let i = 1; i >= 0; i--) {
			const frame: Frame = {
				...{ dt: 1 / 30, time: second - i / 30, camera, look: to, above: camera.position.y },
				...{ sun: light.now, air, quality }
			};
			share(frame);
			this.sky!.update(frame);
			const [a, b] = [tent.side * (SETBACK - eye[2]), tent.b + tent.side * eye[0]];
			this.halls.doors(party.uInner.value);
			this.halls.update(frame, a, b, light.exposure, true);
			this.pipeline.render(frame);
			const { render, memory, programs } = renderer.info;
			stats = {
				...{ calls: render.calls, triangles: render.triangles, textures: memory.textures },
				...{ programs: programs?.length, ms: Math.round(performance.now() - began) }
			};
		}
		return { stats, picture: renderer.domElement.toDataURL('image/jpeg', 0.92) };
	}
}

// Every model of a person is made once: the body has to be here before the first guest.
await openPeople();
const solo = new HallSolo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: HallSolo }).solo = solo;
