// Draws the trains: near ones with their seats and poles behind the glass, far ones as a shell.
import {
	type BufferGeometry,
	DynamicDrawUsage,
	Group,
	InstancedBufferAttribute,
	InstancedMesh,
	type Material,
	Matrix4,
	Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { newPose } from '../../move/ride';
import type { Frame } from '../../part';
import { Movers } from '../../render/gather/movers';
import { made } from '../../render/queue';
import { type Car, carsOf } from '../../under/cars';
import { carriageInPieces } from '../../under/trains/body';
import { matrixOf } from '../../under/trains/fleet';
import { MAKES } from '../../under/trains/makes';
import { along, spot, type Track } from '../field/tracks';
import { runAt, type Service, UNIT } from './timetable';
import { ridersOf } from './riders';
import { roofOf } from './roof';
import { CARRIAGE, COLOURS, shell, trainSkins } from './skin';
import { Spill } from './spill';
import { underOf } from './under';

type Look = 's-head' | 's-middle';
const LOOKS: readonly Look[] = ['s-head', 's-middle'];
/** Metres from the eye up to which one sees into a train. */
const INTO = 95;
const [MOST_NEAR, MOST_FAR] = [14, 72];
/** Carriages one train may have, and how much nearer than somebody on foot each of them counts. */
const [CARS, SEEN] = [12, 0.33];

class Lot {
	readonly meshes: InstancedMesh[];
	private readonly car: InstancedBufferAttribute;
	count = 0;

	constructor(
		shapes: readonly [BufferGeometry, Material][],
		private readonly most: number
	) {
		this.car = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
		this.car.setUsage(DynamicDrawUsage);
		this.meshes = shapes.map(([shape, skin], i) => {
			shape.setAttribute('aCar', this.car);
			const mesh = new InstancedMesh(shape, skin, most);
			mesh.frustumCulled = false;
			mesh.matrixAutoUpdate = false;
			mesh.castShadow = i === 0;
			mesh.receiveShadow = true;
			mesh.count = 0;
			mesh.name = `train ${i ? 'panes' : 'bodies'}`;
			return mesh;
		});
		for (const mesh of this.meshes.slice(1)) {
			mesh.instanceMatrix = this.meshes[0]!.instanceMatrix;
			mesh.renderOrder = 5;
		}
	}

	put(m: Matrix4, lead: number, left: number, right: number, livery: number): void {
		if (this.count >= this.most) return;
		m.toArray(this.meshes[0]!.instanceMatrix.array, this.count * 16);
		this.car.setXYZW(this.count++, lead, left, right, livery);
	}

	send(): void {
		for (const mesh of this.meshes) {
			mesh.count = this.count;
			mesh.visible = this.count > 0;
		}
		this.meshes[0]!.instanceMatrix.needsUpdate = this.car.needsUpdate = true;
		this.count = 0;
	}

	dispose(): void {
		for (const mesh of this.meshes) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
	}
}

export class Trains {
	readonly object = new Group();
	private readonly skins = trainSkins();
	private readonly spill = new Spill(MOST_FAR, this.skins.lamps);
	private readonly near = {} as Record<Look, Lot>;
	private readonly far = {} as Record<Look, Lot>;
	private readonly parked: { track: number; at: number; livery: number; units: number }[] = [];
	private readonly pose = newPose();
	private readonly spots = [spot(), spot()] as const;
	private readonly matrix = new Matrix4();
	private readonly eye = new Vector3();
	private readonly movers = new Movers();

	constructor(
		private readonly tracks: readonly Track[],
		readonly plan: readonly Service[]
	) {
		this.park();
		this.movers.drawnBy(this.skins.body, CARRIAGE);
		this.object.add(this.spill.mesh);
	}

	/** Builds one kind of carriage: near with all that is in it, and its shell for afar. In pieces, for
	 * whoever comes by while a picture is running. */
	*growing(look: Look): Generator<void, void> {
		const { body: hull, panes } = yield* carriageInPieces(MAKES[look]);
		yield;
		const roof = roofOf(look);
		yield;
		const under = underOf(look);
		yield;
		const riders = ridersOf(MAKES[look]);
		yield;
		const body = mergeGeometries([hull, roof, under, riders]);
		hull.dispose();
		yield;
		this.far[look] = new Lot([[shell(body, panes), this.skins.body]], MOST_FAR);
		yield;
		this.near[look] = new Lot(
			[
				[body, this.skins.body],
				[panes, this.skins.panes]
			],
			MOST_NEAR
		);
		this.object.add(...this.near[look].meshes, ...this.far[look].meshes);
	}
	grow(look: Look): void {
		made(this.growing(look));
	}

	/** On tracks nobody runs on a few trains wait for tomorrow. */
	private park(): void {
		const busy = new Set(this.plan.map((s) => s.track));
		this.tracks.forEach(({ long, wood }, i) => {
			if (busy.has(i) || !wood || long < 190 || this.parked.length > 5) return;
			this.parked.push({ track: i, at: long * 0.5, livery: i % 3, units: 1 });
		});
	}

	update({ time, air, camera }: Frame): void {
		this.eye.copy(camera.position);
		this.skins.lamps.value = air.night;
		this.plan.forEach((s, n) => {
			const track = this.tracks[s.track]!;
			const run = runAt(s, n, track.long, time, air.hour);
			const way = run.way ?? (run.back ? (-s.way as 1 | -1) : s.way);
			const open = run.open * (run.door ?? s.door);
			if (run.on) this.train(run.track ?? s.track, run.at, way, s.units, s.livery, open, n);
		});
		for (const p of this.parked) this.train(p.track, p.at, 1, p.units, p.livery, 0);
		this.spill.send();
		for (const look of LOOKS) {
			this.near[look].send();
			this.far[look].send();
		}
	}

	private train(
		track: number,
		at: number,
		way: 1 | -1,
		units: number,
		livery: number,
		open: number,
		/** Its number in the plan; whoever waits for tomorrow has none. */
		who = -1
	): void {
		const awake = who >= 0;
		const own = this.tracks[track]!;
		// Told for one unit, three times over: cars.ts knows trains of two and of three.
		const cars = units === 1 ? carsOf(UNIT * 2).slice(0, 4) : carsOf(UNIT * units);
		const shift = units === 1 ? -UNIT / 2 : 0;
		const half = (units * UNIT) / 2;
		for (const [k, car] of cars.entries()) {
			const mid = car.at + shift;
			const place = at + way * mid;
			// The end of the track is the mouth of a tunnel or the rim of the map.
			if (place < 2 || place > own.long - 2) continue;
			this.stand(own, at, way, mid, car);
			const m = matrixOf(this.pose, car.turned, this.matrix);
			const off = Math.hypot(
				this.pose.x - this.eye.x,
				this.pose.y - this.eye.y,
				this.pose.z - this.eye.z
			);
			const outer = Math.abs(mid) + car.long / 2 > half - 1;
			const lead = awake && outer && car.look === 's-head' ? (car.turned ? 2 : 1) : 0;
			const side = car.turned ? -open : open;
			const lot = off < INTO ? this.near[car.look as Look] : this.far[car.look as Look];
			const number = who * CARS + k;
			if (awake) this.spill.put(m);
			if (awake) this.movers.tell(number, off * SEEN, m.elements);
			const told = livery + (awake ? number * COLOURS : 0);
			lot.put(m, lead, Math.max(side, 0), Math.max(-side, 0), told);
		}
	}

	/** A body stands on two pivots that follow the track. */
	private stand(track: Track, at: number, way: 1 | -1, mid: number, car: Car): void {
		const [f, b] = this.spots;
		along(track, at + way * (mid + car.front), f);
		along(track, at + way * (mid + car.back), b);
		const k = -car.back / (car.front - car.back);
		const [dx, dy, dz] = [f.x - b.x, f.y - b.y, f.z - b.z];
		const l = Math.hypot(dx, dy, dz) || 1;
		const { pose } = this;
		pose.x = b.x + dx * k;
		pose.y = b.y + dy * k;
		pose.z = b.z + dz * k;
		pose.fx = dx / l;
		pose.fy = dy / l;
		pose.fz = dz / l;
		pose.lean = 0;
	}

	dispose(): void {
		for (const look of LOOKS) {
			this.near[look].dispose();
			this.far[look].dispose();
		}
		this.spill.dispose();
		this.skins.body.dispose();
		this.skins.panes.dispose();
	}
}
