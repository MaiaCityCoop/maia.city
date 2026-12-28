// Draws everything that drives or stands on the road with one call per picture: all models lie in
// one batch, and each vehicle picks the degree of detail its distance needs.
import {
	BatchedMesh,
	type BufferGeometry,
	Matrix4,
	MeshDepthMaterial,
	RGBADepthPacking,
	Sphere
} from 'three';
import type { Frame } from '../part';
import { roads } from '../render/carry';
import { BATCHED, Movers } from '../render/gather/movers';
import { settle } from '../render/once';
import { made, pause } from '../render/queue';
import type { Small } from '../small';
import { Ring } from '../ring';
import { Cards, LAMP, type Paint, vehicleDepth, vehiclePaint } from './look/material';
import { buildModels, DEGREES, type Model, type Models, modelling } from './models/library';
import { STANDS } from './sim/kinds';
import type { Pose } from './sim/pose';

/** Metres at a normal lens up to which each degree of detail is used. */
const REACH = [22, 70, 210, 480];
/** What is large stays large for longer, and a tram has few triangles for its size. */
const LARGE = { head: 0.45, middle: 0.45, power: 0.45, tail: 0.45, bus: 0.5 } as Partial<
	Record<Model, number>
>;
/** A car is as much to look at as somebody at a third of its distance (render/gather/movers.ts). */
const SEEN = 0.33;
/** What stands behind the viewer still throws its shadow into the picture up to here. */
const BEHIND = 45;
/** Metres around the eye in which vehicles are always drawn, even when one looks at a place far off:
 * the tram one sits in, and what comes towards it. */
const BESIDE = 120;
/** No houses on either side, as a vehicle has it before anybody has looked for them. */
const NOTHING = [0, 0, 0, 0] as const;

export class Fleet {
	readonly mesh: BatchedMesh;
	readonly cards: Cards;
	readonly paint: Paint;
	private readonly shapes = new Map<Model, number[]>();
	private readonly degree: Int8Array;
	private readonly model: Model[] = [];
	private readonly matrix = new Matrix4();
	private readonly movers = new Movers();
	private near = 1;
	private ahead = [0, 0, 0];
	private eye = [0, 0, 0];

	/** How far around whoever looks on a small city draws them. */
	readonly ring: Ring;

	/** Room for `vehicles`, and for what stands on the pavements beside them. */
	constructor(vehicles: number, small?: Small, stands = STANDS, ready?: Models) {
		this.ring = new Ring(small);
		const models = ready ?? buildModels(roads.finest);
		const count = vehicles + stands;
		let [points, corners] = [0, 0];
		for (const g of new Set([...models.values()].flat())) {
			points += g.attributes.position!.count;
			corners += g.index!.count;
		}
		this.cards = new Cards(count);
		this.paint = vehiclePaint(this.cards);
		this.movers.drawnBy(this.paint.material, BATCHED);
		this.mesh = new BatchedMesh(count, points, corners, this.paint.material);
		this.mesh.customDepthMaterial = vehicleDepth(
			this.cards,
			new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
		);
		this.mesh.name = 'vehicles';
		this.mesh.castShadow = this.mesh.receiveShadow = true;
		this.mesh.frustumCulled = false;
		this.mesh.sortObjects = false;
		this.degree = new Int8Array(count).fill(-1);
		if (!ready) made(this.fill(models));
	}

	/** The same step by step, while the picture goes on: its bodies are made here, one by one, and of a
	 * street where only a few kinds drive nobody asks for another one. */
	static *of(
		vehicles: number,
		small?: Small,
		stands?: number,
		only?: Model[]
	): Generator<void, Fleet> {
		const models = yield* modelling(roads.finest, only);
		const fleet = yield* pause(new Fleet(vehicles, small, stands, models));
		yield* fleet.fill(models);
		return fleet;
	}

	private *fill(models: Models): Generator<void, void> {
		const known = new Map<BufferGeometry, number>();
		const idOf = (g: BufferGeometry): number => {
			const id = known.get(g) ?? this.mesh.addGeometry(g);
			known.set(g, id);
			g.dispose();
			return id;
		};
		for (const [m, shapes] of models) {
			this.shapes.set(m, shapes.map(idOf));
			yield;
		}
		// How far each shape reaches is asked while it is drawn, when its corners are gone.
		for (const ids of this.shapes.values())
			for (const id of ids) this.mesh.getBoundingSphereAt(id, new Sphere());
		settle(this.mesh);
	}

	/** Takes up one more vehicle and gives back its number. */
	add(model: Model): number {
		const id = this.mesh.addInstance(this.shapes.get(model)![0]!);
		this.model[id] = model;
		this.mesh.setVisibleAt(id, false);
		return id;
	}

	/** Makes another vehicle of one that nobody sees. What stood beside the old one does not stand
	 * beside the new one. */
	turn(id: number, model: Model): void {
		this.hide(id);
		this.model[id] = model;
		this.beside(id, NOTHING);
	}

	/** Whether a place is so near that its reflections can be told apart. */
	close(p: Pose, metres: number): boolean {
		const [dx, dz] = [p.x - this.eye[0]!, p.z - this.eye[2]!];
		return dx * dx + dz * dz < metres * metres;
	}

	/** Remembers where this frame looks from. */
	look(frame: Frame): void {
		const { camera, quality } = frame;
		this.ring.follow(frame);
		const e = camera.matrixWorld.elements;
		this.ahead[0] = -e[8]!;
		this.ahead[1] = -e[9]!;
		this.ahead[2] = -e[10]!;
		this.eye[0] = e[12]!;
		this.eye[1] = e[13]!;
		this.eye[2] = e[14]!;
		const lens = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((42 * Math.PI) / 360);
		this.near = lens * (quality === 'high' ? 1 : quality === 'medium' ? 1.3 : 1.8);
	}

	hide(id: number): void {
		if (this.degree[id] === -1) return;
		this.degree[id] = -1;
		this.mesh.setVisibleAt(id, false);
	}

	/** Chooses the detail for a place; false if nobody could see it. */
	show(id: number, x: number, y: number, z: number): boolean {
		const [dx, dy, dz] = [x - this.eye[0]!, y - this.eye[1]!, z - this.eye[2]!];
		const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
		const deep = dx * this.ahead[0]! + dy * this.ahead[1]! + dz * this.ahead[2]!;
		if ((deep < -8 && d > BEHIND) || (d > BESIDE && this.ring.out(x, z))) {
			this.hide(id);
			return false;
		}
		const model = this.model[id]!;
		const far = d * this.near * (LARGE[model] ?? 1);
		const last = DEGREES[model] - 1;
		let k = 0;
		while (k < last && far > REACH[k]!) k++;
		if (this.degree[id] === k) return true;
		if (this.degree[id] === -1) this.mesh.setVisibleAt(id, true);
		this.degree[id] = k;
		this.mesh.setGeometryIdAt(id, this.shapes.get(model)![k]!);
		return true;
	}

	/** Puts a vehicle at its place. `lean` tips it to the left, `dive` its nose up. */
	place(id: number, p: Pose, lean = 0, dive = 0): void {
		const e = this.matrix.elements;
		let [fx, fy, fz] = [p.fx, p.fy + dive, p.fz];
		const l = 1 / Math.sqrt(fx * fx + fy * fy + fz * fz);
		fx *= l;
		fy *= l;
		fz *= l;
		// The left side: level, and square to the way forward.
		const k = 1 / Math.sqrt(fx * fx + fz * fz);
		const [lx, lz] = [fz * k, -fx * k];
		const [ux, uy, uz] = [fy * lz, fz * lx - fx * lz, -fy * lx];
		const [c, s] = [Math.cos(lean), Math.sin(lean)];
		e[0] = lx * c - ux * s;
		e[1] = -uy * s;
		e[2] = lz * c - uz * s;
		e[4] = ux * c + lx * s;
		e[5] = uy * c;
		e[6] = uz * c + lz * s;
		e[8] = fx;
		e[9] = fy;
		e[10] = fz;
		e[12] = p.x;
		e[13] = p.y;
		e[14] = p.z;
		this.mesh.setMatrixAt(id, this.matrix);
		const far = Math.hypot(p.x - this.eye[0]!, p.y - this.eye[1]!, p.z - this.eye[2]!);
		this.movers.tell(id, far * (LARGE[this.model[id]!] ?? 1) * SEEN, e);
	}

	/** The colour of the paint, as light; the lamps that are on; the writing; the seats. What chance
	 * gives a vehicle goes by its `own` number, for its body may be another's next time. */
	dress(
		id: number,
		colour: [number, number, number],
		board: number,
		plate: number,
		own = id
	): void {
		const { data } = this.cards;
		const at = this.cards.at(id);
		data.set(colour, at);
		data[at + 8] = board;
		data[at + 9] = plate;
		data[at + 7] = (own * 0.618034) % 1;
	}

	seats(id: number, high: number, along: number): void {
		const at = this.cards.at(id);
		this.cards.data[at + 10] = high;
		this.cards.data[at + 11] = along;
	}

	/** The houses on both sides, which its lacquer mirrors. */
	beside(id: number, sides: ArrayLike<number>): void {
		const at = this.cards.at(id) + 12;
		for (let i = 0; i < 4; i++) this.cards.data[at + i] = sides[i]!;
	}

	/** Which lamps are on, and how far the wheels have turned. */
	drive(id: number, lamps: number, roll: number, steer: number, crank = 0): void {
		const { data } = this.cards;
		const at = this.cards.at(id);
		data[at + 3] = lamps;
		data[at + 4] = roll;
		data[at + 5] = steer;
		data[at + 6] = crank;
	}

	/** Sends the numbers to the graphics card. */
	send(): void {
		this.cards.texture.needsUpdate = true;
	}

	dispose(): void {
		this.mesh.dispose();
		this.cards.texture.dispose();
		this.paint.material.dispose();
		this.paint.paper.value?.dispose();
	}
}

export { LAMP };
