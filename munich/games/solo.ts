// One game alone on a paved floor under the city's own sky and light: the page for whoever builds
// one. It opens in seconds, where the whole city takes minutes, and the game comes through the same
// door, with the same walker and the same key as in the city.
//
//   bun munich/games/look.ts bell                     to play it: open the address it prints
//   bun munich/games/look.ts bell <outDir> <width> "name:x,y,z>x,y,z:3:f@0.5" ...   for pictures
import {
	ACESFilmicToneMapping,
	Mesh,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import type { World } from '../film/types';
import { airFor } from '../engine/air';
import { Guests } from '../engine/guest';
import type { Town } from '../engine/move/mover';
import { newMover, stand } from '../engine/move/mover';
import { placedAt } from '../engine/move/camera';
import { Space } from '../engine/move/space';
import { newWish, type Wish } from '../engine/move/wish';
import type { Air, Frame, Part } from '../engine/part';
import type { Kit } from '../engine/parts';
import { type Pass, Pipeline } from '../engine/render/pipeline';
import { buildSky } from '../engine/sky';
import { Light } from '../engine/sky/light';
import { DAY, sunAt } from '../engine/sun';
import { share } from '../engine/surface';
import { material } from '../engine/materials';
import type { Manifest } from '../modules/door/contract';
import { type Addresses, Playing } from '../modules/play';
import { bodiesOf, floorOf, toCity } from '../modules/play/place';
import '../engine/solid/register';

type V3 = readonly [number, number, number];
/** What hands do in a script: from `at` on, for `long` seconds, or one press of the key. */
export type Act = { at: number; long: number; wish: Partial<Wish> };
export type Shot = {
	/** In the place's own metres; left out: through the player's own eyes. */
	eye?: { from: V3; to: V3; fov: number };
	/** Seconds of play before the picture, and what the player does in them. */
	seconds: number;
	acts: Act[];
	world: World;
};
export type Told = {
	calls: number;
	triangles: number;
	/** Milliseconds: the module's last step, and the page's own work for the game in a picture. */
	step: number;
	page: number;
	told: string[];
	over: string;
	text: string;
	score: string;
	hint: string;
};
const STEP = 1 / 60;

export class GameSolo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(60, 16 / 9, 0.06, 9000);
	readonly renderer: WebGLRenderer;
	readonly playing: Playing;
	readonly guests: Guests;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private readonly sky: Part;
	readonly town: Town;
	private readonly look = new Vector3();
	private air: Air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	world: World = { hour: 11, season: 'summer', weather: 'clear' };
	time = 100;

	constructor(
		canvas: HTMLCanvasElement,
		readonly manifest: Manifest,
		files: Addresses,
		/** What the city itself builds at the place, on a lawn instead of slabs. */
		private readonly spot?: Part
	) {
		const { scene, camera } = this;
		const renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer = renderer;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = PCFShadowMap;
		renderer.toneMapping = ACESFilmicToneMapping;
		renderer.outputColorSpace = SRGBColorSpace;
		renderer.info.autoReset = false;
		this.light = new Light(scene);
		this.pipeline = new Pipeline(renderer, scene, camera);
		const height = () => 0;
		const { pass } = this;
		this.sky = buildSky({ scene, renderer, height, pass } as unknown as Kit) as Part;
		this.playing = new Playing({ height, renderer, scene, files }, [manifest]);
		const { place, join } = manifest;
		const floor = material(spot ? 'lawn' : 'slabs');
		const ground = new Mesh(new PlaneGeometry(240, 240).rotateX(-Math.PI / 2), floor);
		ground.receiveShadow = true;
		ground.position.set(place.at[0], 0, place.at[1]);
		scene.add(this.sky.object, ground, this.playing.object);
		if (spot) scene.add(spot.object);
		const space = new Space(height, [], undefined, bodiesOf([manifest], height));
		space.rooms.push(this.playing.indoors);
		this.town = { space, air: this.air, rides: [], yards: [] };
		const at = toCity(place, ...(join?.at ?? ([0, place.size[2] / 2] as const)));
		const mover = newMover({ ...at, zoom: 0, yaw: place.turn, tilt: 0 });
		stand(mover, at.x, floorOf(place, height), at.z, place.turn);
		this.guests = new Guests(mover, this.town, { playing: this.playing });
	}

	readonly pass = (step: Pass) => this.pipeline.join(step);

	size(width: number, height: number, ratio = 1): void {
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		this.pipeline.size(width, height, ratio);
	}

	/** One step of whoever plays here; nothing is drawn. */
	step(wish: Wish, dt: number): void {
		this.time += dt;
		const { season, weather, hour } = this.world;
		this.air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		this.town.air = this.air;
		const { x, y, z, yaw, pitch, fov } = this.guests.step(wish, dt, this.time);
		const { camera } = this;
		camera.position.set(x, y, z);
		this.look.set(...placedAt({ x, y, z, yaw, pitch, roll: 0, fov }).look);
		camera.lookAt(this.look);
		camera.fov = fov;
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
		this.playing.update({ dt, camera, above: y, air: this.air });
	}

	draw(dt: number): void {
		const { camera, light, look, air, renderer, time } = this;
		light.set(air);
		light.follow(camera, look);
		renderer.toneMappingExposure = light.exposure;
		const above = camera.position.y;
		const frame: Frame = { dt, time, camera, look, above, sun: light.now, air, quality: 'high' };
		share(frame);
		this.sky.update(frame);
		this.spot?.update(frame);
		this.pipeline.render(frame);
	}

	/** Plays a script step by step, waiting for the module at each, and draws the end of it. */
	async shot({ eye, seconds, acts, world }: Shot): Promise<Told> {
		this.world = world;
		const wish = newWish();
		const { playing, guests, camera, manifest } = this;
		// A busy computer takes its time to start a worker and to make the shaders.
		const until = performance.now() + 90_000;
		const there = () =>
			(playing.rooms[0]?.link.done ?? -1) > 0 && !!playing.rooms[0]!.things?.object.visible;
		while (!there() && !playing.broken.size && performance.now() < until) {
			this.step(wish, STEP);
			await new Promise((done) => setTimeout(done, 4));
		}
		for (let t = 0; t < seconds; t += STEP) {
			Object.assign(wish, newWish());
			for (const { at, long, wish: own } of acts)
				if (own.act && t >= at && t < at + long) wish.down = true;
				else if (own.act ? Math.abs(t - at) < STEP / 2 : t >= at && t < at + long)
					Object.assign(wish, own);
			this.step(wish, STEP);
			const link = playing.rooms[0]?.link;
			for (let n = 0; link && !link.over && link.done < link.next - 1 && n < 500; n++)
				await new Promise((done) => setTimeout(done, 1));
		}
		if (eye) {
			const { place } = manifest;
			const point = ([x, y, z]: V3) => {
				const flat = toCity(place, x, z);
				return new Vector3(flat.x, y + (place.up ?? 0), flat.z);
			};
			camera.position.copy(point(eye.from));
			this.look.copy(point(eye.to));
			camera.lookAt(this.look);
			camera.fov = eye.fov;
			camera.updateProjectionMatrix();
			camera.updateMatrixWorld();
			for (const room of playing.rooms) room.seenFrom(camera);
		}
		const count = (visible: boolean) => {
			playing.object.visible = visible;
			this.renderer.info.reset();
			this.draw(1 / 30);
			const { calls, triangles } = this.renderer.info.render;
			return { calls, triangles };
		};
		this.draw(1 / 30);
		await new Promise((done) => setTimeout(done, 400));
		count(true);
		const [without, all] = [count(false), count(true)];
		const room = playing.rooms[0];
		const { board } = room ?? {};
		return {
			calls: all.calls - without.calls,
			triangles: all.triangles - without.triangles,
			step: room?.link.took ?? 0,
			page: room?.cost ?? 0,
			told: [...(room?.link.told ?? [])],
			over: [...playing.broken.values()].join(),
			text: [board?.text, ...(board?.rows ?? [])].filter(Boolean).join(' / '),
			score: board?.score?.join(' : ') ?? '',
			hint: guests.traveller.m.hint.line
		};
	}
}
