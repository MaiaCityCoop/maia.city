// Draws what belongs to whoever moves: the drone, bicycles at the racks, motorcycles, a bus that
// waits for a driver, and the insides one sees from a seat. All of it lies in one batch with the
// vehicles' own material, so it costs a single draw call.
import { BatchedMesh, type BufferGeometry, Matrix4, Sphere } from 'three';
import { BATCHED, HERE, Movers } from '../render/gather/movers';
import { settle } from '../render/once';
import { made, pause } from '../render/queue';
import { light } from '../traffic/drive';
import { Cards } from '../traffic/look/material';
import { busesOn } from '../traffic/look/sheet';
import { bus } from '../traffic/models/bus';
import { MAKES } from './makes';
import { garageDepth, garagePaint } from './paint';
import { Rear } from './rear';
import type { Pose } from './ride';
import { alone, fromSaddle, ridden } from './things/bicycle';
import { cockpitShape, wheelShape } from './things/cockpit';
import { needleShape } from './things/dial';
import { droneShape } from './things/drone';
import { fellow, FIGURES } from './things/fellow';
import { handsShape, palmShape } from './things/hands';
import { motorcycleShape, riderShape } from './things/motorcycle';
import { unglazed } from './things/only';

const CARS = ['compact', 'estate', 'suv', 'saloon', 'van'] as const;

type Making = [name: string, make: () => BufferGeometry];
/** Every model by its name, and how it is made. */
const MODELS: readonly Making[] = [
	['drone', () => droneShape().build(50)],
	['palm', () => palmShape().build(70)],
	['motorcycle', () => motorcycleShape(0).build(48)],
	['motorcycle far', () => motorcycleShape(1).build(48)],
	['rider', () => riderShape(false).build(70)],
	['rider own', () => riderShape(true).build(70)],
	['bus', () => bus(0).build()],
	['bus own', () => unglazed(bus(0).build())],
	['bus far', () => bus(2).build()],
	['wheel', () => wheelShape(false).build(50)],
	['wheel big', () => wheelShape(true).build(50)],
	['needle', () => needleShape().build()],
	['hands', () => handsShape(false).build(70)],
	['hands big', () => handsShape(true).build(70)],
	['cockpit bus', () => cockpitShape(MAKES.bus, 'bus').build()],
	...(['bike', 'cargo'] as const).flatMap((kind): Making[] => [
		[kind, () => alone(kind, 0)],
		[`${kind} far`, () => alone(kind, 1)],
		[`${kind} own`, () => fromSaddle(kind)],
		[`${kind} ridden`, () => ridden(kind, 0)]
	]),
	...CARS.map((kind): Making => [`cockpit ${kind}`, () => cockpitShape(MAKES[kind], kind).build()]),
	...FIGURES.map((f, i): Making => [`fellow ${i}`, () => fellow(f)])
];

/** Builds the models one by one: all of them, or those that somebody shows. */
export function* modelling(
	shown: (name: string) => boolean = () => true
): Generator<void, Map<string, BufferGeometry>> {
	const list = new Map<string, BufferGeometry>();
	for (const [name, make] of MODELS) if (shown(name)) list.set(name, yield* pause(make()));
	return list;
}

const matrix = new Matrix4();

export class Garage {
	readonly mesh: BatchedMesh;
	/** What its mirrors show. */
	readonly rear = new Rear();
	private readonly cards: Cards;
	private readonly paint;
	private readonly shapes = new Map<string, number>();
	private readonly shown: string[] = [];
	private readonly movers = new Movers();

	/** With room for `count` things; the drone has to be among the models. */
	constructor(count: number, list = made(modelling())) {
		let [points, corners] = [0, 0];
		for (const g of list.values()) {
			points += g.attributes.position!.count;
			corners += g.index!.count;
		}
		this.cards = new Cards(count);
		this.paint = garagePaint(this.cards, this.rear);
		this.movers.drawnBy(this.paint.material, BATCHED);
		this.mesh = new BatchedMesh(count, points, corners, this.paint.material);
		this.mesh.customDepthMaterial = garageDepth(this.cards);
		this.mesh.name = 'garage';
		this.mesh.castShadow = this.mesh.receiveShadow = true;
		this.mesh.frustumCulled = false;
		this.mesh.sortObjects = false;
		for (const [name, g] of list) {
			this.shapes.set(name, this.mesh.addGeometry(g));
			g.dispose();
		}
		const first = this.shapes.get('drone')!;
		for (let i = 0; i < count; i++) {
			this.mesh.addInstance(first);
			this.mesh.setVisibleAt(i, false);
			this.shown.push('');
		}
	}

	/** To be called when every thing is in it, with the numbers of `more` that somebody else has put
	 * there: the page lets go of its copy of them as soon as they are on the card. How far each
	 * reaches is asked later, when its corners are gone. */
	full(more: Iterable<number> = []): void {
		for (const id of [...this.shapes.values(), ...more])
			this.mesh.getBoundingSphereAt(id, new Sphere());
		settle(this.mesh);
	}

	/** Shows thing number `i` as a model, or hides it. */
	show(i: number, model: string): void {
		if (this.shown[i] === model) return;
		if (!model !== !this.shown[i]) this.mesh.setVisibleAt(i, !!model);
		if (model) this.mesh.setGeometryIdAt(i, this.shapes.get(model)!);
		this.shown[i] = model;
	}

	dress(i: number, colour: number, share: number): void {
		const at = this.cards.at(i);
		this.cards.data.set(light(colour), at);
		this.cards.data[at + 7] = share;
	}

	/** Lamps, and how far wheels, bars and pedals have turned. */
	turn(i: number, lamps: number, roll: number, steer: number, crank: number): void {
		const at = this.cards.at(i);
		this.cards.data[at + 3] = lamps;
		this.cards.data[at + 4] = roll;
		this.cards.data[at + 5] = steer;
		this.cards.data[at + 6] = crank;
	}

	/** The board with a line of the buses, by its number among them. */
	line(i: number): number {
		return busesOn(this.paint.paper.value) + i;
	}

	/** The board or the inks it carries, and its number plate; both from traffic/look/sheet.ts. */
	write(i: number, board: number, plate = 0): void {
		const at = this.cards.at(i);
		this.cards.data[at + 8] = board;
		this.cards.data[at + 9] = plate;
	}

	/** Puts a thing at a pose; the same frame as in ride.ts. */
	place(i: number, p: Pose, dive = 0): void {
		this.put(i, frameOf(p, dive, matrix));
	}
	put(i: number, m: Matrix4): void {
		this.mesh.setMatrixAt(i, m);
		// Handlebars, a wheel and the hands on it: right before the eye.
		this.movers.tell(i, HERE, m.elements);
	}

	send(lamps: number): void {
		this.paint.lamps.value = lamps;
		this.cards.texture.needsUpdate = true;
	}

	dispose(): void {
		this.mesh.dispose();
		this.mesh.customDepthMaterial?.dispose();
		this.cards.texture.dispose();
		this.paint.paper.value?.dispose();
		this.paint.material.dispose();
	}
}

/** A body's own frame as a matrix: left, up, ahead. */
export function frameOf(p: Pose, dive: number, out: Matrix4): Matrix4 {
	let [fx, fy, fz] = [p.fx, p.fy + dive, p.fz];
	const l = 1 / Math.hypot(fx, fy, fz);
	fx *= l;
	fy *= l;
	fz *= l;
	const k = 1 / Math.hypot(fx, fz);
	const [lx, lz] = [fz * k, -fx * k];
	const [ux, uy, uz] = [fy * lz, fz * lx - fx * lz, -fy * lx];
	const [c, s] = [Math.cos(p.lean ?? 0), Math.sin(p.lean ?? 0)];
	return out.set(
		...([lx * c - ux * s, ux * c + lx * s, fx, p.x] as const),
		...([-uy * s, uy * c, fy, p.y] as const),
		...([lz * c - uz * s, uz * c + lz * s, fz, p.z] as const),
		...([0, 0, 0, 1] as const)
	);
}
