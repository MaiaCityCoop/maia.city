// The world under the streets with nothing above it: the real light, trains and picture steps, but
// no city to open. The page behind film/under.ts, for whoever builds a station.
import {
	ACESFilmicToneMapping,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import { type HeightAt, heightField, type HeightMeta } from '../../city/height';
import { load } from '../../city/pack';
import type { World } from '../../film/types';
import { airFor } from '../air';
import { newPose, outward } from '../move/ride';
import type { Frame } from '../part';
import { Pipeline } from '../render/pipeline';
import type { V3 } from '../rooms/contract';
import { Shelf } from '../rooms/shelf';
import { Light } from '../sky/light';
import { DAY, sunAt } from '../sun';
import { share } from '../surface';
import { carsOf, poseCar } from './cars';
import { readWays, type UnderMeta, type Ways } from './data';
import { Under } from './index';
import { spot } from './line';
import { RISE } from './places';
import { frameOf } from './stations/plain';
import { openPeople } from '../people/measured';

/**
 * Where a look stands. With a track: metres right of its middle, over the platform, and ahead of
 * the platform's middle, following the bends. Without one: the room's own metres.
 */
export type From = {
	station: string;
	track?: string;
	/** In this body, 0 in front, of the train nearest to the station: metres left, up, ahead. */
	body?: number;
};

export class Solo {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(60, 16 / 9, 0.12, 2000);
	readonly renderer: WebGLRenderer;
	under?: Under;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private height: HeightAt = () => 0;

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

	/** Opens the floors of some stations; the others stay without light. */
	async open(stations: readonly string[], width: number, height: number): Promise<string[]> {
		await openPeople();
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const [baked, terrain] = await Promise.all([
			load<UnderMeta>('/assets/under.bin'),
			load<HeightMeta>('/assets/terrain.bin')
		]);
		this.height = heightField(terrain.meta, terrain.arrays.cm as Int16Array);
		const ways = readWays(baked);
		const shelf = new Shelf((file) => `/assets/under-${file}.bin`);
		const under = new Under(this.renderer, this.scene, ways, this.height, shelf);
		this.under = under;
		this.scene.add(under.object);
		const names = ways.floors.filter((f) => stations.some((s) => named(f, s))).map((f) => f.name);
		await under.ready(names);
		return names;
	}

	/** The platform of a station a track runs through; without a track, its first floor. */
	private stop({ station, track }: From) {
		const { ways } = this.under!;
		const floors = ways.floors.filter((f) => named(f, station));
		if (!floors.length) throw new Error(`no floor or station ${station}`);
		if (!track) return { floor: floors[0]! };
		const halls = ways.halls.filter((h) => floors.some((f) => f.halls.includes(h.place)));
		const hall = halls.find((h) => h.rails.some((r) => r.track === track));
		if (!hall) throw new Error(`${track} does not stop at ${station}`);
		return { floor: floors[0]!, hall, rail: hall.rails.find((r) => r.track === track)! };
	}

	/** From a look's own metres to the city's. */
	place(from: From, [x, y, z]: V3): Vector3 {
		const { ways } = this.under!;
		const { floor, hall, rail } = this.stop(from);
		if (!hall) {
			const [a, b] = frameOf(floor, ways).turn.back([x, z]);
			return new Vector3(a, floor.y + y, b);
		}
		const at = ways.tracks.find((t) => t.name === rail.track)!.line.read(rail.at + z, spot());
		const k = x / Math.hypot(at.dx, at.dz);
		return new Vector3(at.x - at.dz * k, at.y + RISE[hall.system] + y, at.z + at.dx * k);
	}

	/** From the metres of a train's own body, once the trains stand where their second has them. */
	private aboard(from: From, [left, up, ahead]: V3): Vector3 {
		const { ways, trains } = this.under!;
		const { rail } = this.stop(from);
		const track = ways.tracks.findIndex((t) => t.name === from.track);
		const own = trains.list.slice(0, trains.count).filter((t) => t.track === track);
		const far = (t: { at: number }) => Math.abs(t.at - rail!.at);
		const [train] = own.sort((a, b) => far(a) - far(b));
		if (!train) throw new Error(`no train on ${from.track} at this second`);
		const pose = newPose();
		poseCar(ways.tracks[track]!.line, train.at, carsOf(train.long)[from.body!]!, pose);
		return outward(pose, left, up, ahead, new Vector3()) as Vector3;
	}

	look(from: From, eye: V3, to: V3, fov: number, { hour, season, weather }: World, second: number) {
		const { camera, light, renderer } = this;
		const under = this.under!;
		camera.fov = fov;
		camera.updateProjectionMatrix();
		under.trains.to(second, hour);
		const stand = (p: V3) => (from.body === undefined ? this.place(from, p) : this.aboard(from, p));
		camera.position.copy(stand(eye));
		const at = stand(to);
		camera.lookAt(at);
		camera.updateMatrixWorld();
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		const start = performance.now();
		const { x, y, z } = camera.position;
		const frame: Frame = {
			...{ dt: 0, time: second, camera, look: at, above: y - this.height(x, z) },
			...{ sun: light.now, air, quality: 'high' }
		};
		under.look(camera, 0, second, hour);
		under.update(frame, light);
		share(frame);
		renderer.toneMappingExposure = under.exposure(light.exposure);
		this.pipeline.render(under.calm(frame));
		renderer.getContext().finish();
		const { render, memory } = renderer.info;
		return {
			calls: render.calls,
			triangles: render.triangles,
			textures: memory.textures,
			trains: under.fleet.drawn,
			floor: under.inside?.room.name ?? null,
			quiet: under.quiet,
			exposure: Number(renderer.toneMappingExposure.toPrecision(3)),
			ms: Math.round(performance.now() - start)
		};
	}

	/** Seconds at which a track's next trains stand at a station, for looks that want one there. */
	next(track: string, station: string, from: number, hour: number): number {
		return this.under!.trains.next(track, this.stop({ station, track }).hall!.place, from, hour);
	}
}

const named = (f: Ways['floors'][number], station: string) =>
	f.name === station || f.folder === station || f.halls.includes(station);

const solo = new Solo(document.querySelector('canvas')!);
(globalThis as unknown as { solo: Solo }).solo = solo;
