// One room with nothing around it: the real sun, sky and picture steps, but no city to open. The
// page behind film/room.ts, for whoever builds a room.
import {
	ACESFilmicToneMapping,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import type { World } from '../../film/types';
import { airFor } from '../air';
import type { Frame } from '../part';
import { Pipeline } from '../render/pipeline';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share } from '../surface';
import type { V3 } from './contract';
import { Rooms } from './index';
import { roomNamed } from './named';
import { Shelf } from './shelf';

export class Solo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(60, 16 / 9, 0.3, 9000);
	readonly renderer: WebGLRenderer;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private rooms?: Rooms;

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.light.clouded = () => true;
		this.light.pictured = true;
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	async open(name: string, width: number, height: number): Promise<void> {
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const shelf = new Shelf((file) => `/assets/room-${file}.bin`);
		const rooms = new Rooms(this.renderer, this.scene, () => 0, shelf, [roomNamed(name)], true);
		await rooms.ready();
		this.rooms = rooms;
		this.scene.add(rooms.object);
	}

	/** Eye and look are in the room's own metres. */
	look(eye: V3, look: V3, fov: number, { hour, season, weather }: World, second: number) {
		const rooms = this.rooms!;
		const { camera, light, renderer } = this;
		const { stand } = rooms.first;
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.position.set(...eye).applyMatrix4(stand.toCity);
		const at = new Vector3(...look).applyMatrix4(stand.toCity);
		camera.lookAt(at);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		const start = performance.now();
		const frame: Frame = {
			...{ dt: 0, time: second, camera, look: at, above: eye[1], sun: light.now, air },
			quality: 'high'
		};
		rooms.look(camera, 0);
		rooms.update(frame, light);
		share(frame);
		renderer.toneMappingExposure = rooms.exposure(light.exposure, air.night);
		this.pipeline.render(rooms.calm(frame));
		// Read at once, in the same breath as it was drawn: a page's own screenshot waits for others.
		const picture = renderer.domElement.toDataURL('image/jpeg', 0.93);
		const { render, memory } = renderer.info;
		const stats = {
			calls: render.calls,
			triangles: render.triangles,
			textures: memory.textures,
			exposure: Number(renderer.toneMappingExposure.toFixed(3)),
			key: Number((rooms.inside?.light?.key ?? 0).toPrecision(3)),
			ms: Math.round(performance.now() - start)
		};
		return { picture, stats };
	}
}

const solo = new Solo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: Solo }).solo = solo;
