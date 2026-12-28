// Cars at the kerb in the side streets, where the carriageway leaves room for them.
import type { HeightAt } from '../../city/height';
import { made } from '../render/queue';
import { atStadium } from '../stadium/seam';
import type { Fleet } from './fleet';
import { sidesOf, town } from './look/beside';
import { LAMP } from './look/material';
import { PLATE_COUNT } from './look/paper';
import type { Shine } from './look/shine';
import { paintOf } from './look/stuff';
import { LAMPS, light, modelOf, paintFor, seatOf } from './drive';
import { parking } from './network/lanes';
import { cut, lengthOf, pointAt } from './network/line';
import { along, Near } from './network/near';
import { KERB } from './network/paths';
import type { Plan } from './network/plan';
import { inGiesing, inRegion } from './network/streets';
import { carKind, chance, type Kind, SIZE } from './sim/kinds';
import type { Pose } from './sim/pose';
import { Stands, standsBeside } from './stand';

/** Metres left between two cars, at least, and how much more some drivers leave. */
const TIGHT = 0.65;
const LOOSE = 0.9;
/** Kept free where streets meet: nobody parks within five metres of a corner. */
const CORNER = 6;

/** Metres up to which one can tell what a parked car mirrors. */
export const NEAR = 90;

export type Place = Pose & { kind: Kind; seed: number };

/** Every place where a car stands, on the ground and in the direction of traffic. */
export type Blocked = (x: number, z: number, r: number) => boolean;
export const placesToPark = (plan: Plan, height: HeightAt, blocked: Blocked): Place[] =>
	made(seeking(plan, height, blocked));

/** The same step by step, street by street. */
export function* seeking(plan: Plan, height: HeightAt, blocked: Blocked): Generator<void, Place[]> {
	const [near, rails, buses] = [new Near(), new Near(), new Near()];
	const nets = [plan.net, plan.quiet];
	for (const l of nets.flatMap((net) => [...net.lanes, ...net.links]))
		for (const s of along(l.line, 0)) near.add(s);
	yield;
	for (const r of plan.routes) {
		for (const s of along(r.line, 0)) rails.add(s);
		yield;
	}
	for (const b of plan.buses) {
		for (const s of along(b.path, 0))
			if (inRegion([s.x, s.z]) || inGiesing([s.x, s.z])) buses.add(s);
		yield;
	}
	const free = (net: Near, x: number, z: number, r: number) => net.around(x, z, r).next().done;
	const out: Place[] = [];
	const y = (x: number, z: number) => height(x, z) - KERB;
	for (const e of nets.flatMap((net) => net.graph.edges)) {
		const line = cut(e.line, e.trim[0], lengthOf(e.line) - e.trim[1]);
		const total = lengthOf(line);
		for (const off of parking(e))
			for (let s = CORNER, k = 0; s < total - CORNER - 6; k++) {
				const seed = e.id * 512 + k + (off < 0 ? 256 : 0);
				const kind = carKind(seed);
				const { length } = SIZE[kind];
				const { p, dir } = pointAt(line, s + length / 2);
				s += length + TIGHT + LOOSE * chance(seed, 83);
				if (chance(seed, 81) < 0.16) continue;
				const way = off < 0 && !e.oneway ? -1 : 1;
				const side = off + (chance(seed, 84) - 0.5) * 0.17;
				const [x, z] = [p[0] - dir[1] * side, p[1] + dir[0] * side];
				// Nobody stands quite straight: up to two degrees, some with a wheel turned.
				const turn = (chance(seed, 85) - 0.5) * 0.065;
				const [dx, dz] = [way * (dir[0] - dir[1] * turn), way * (dir[1] + dir[0] * turn)];
				const half = SIZE[kind].length / 2;
				const ends = [-0.95, -0.5, 0, 0.5, 0.95].map((k) => [x + dx * k * half, z + dz * k * half]);
				const wide = SIZE[kind].width / 2;
				if (ends.some(([a, b]) => blocked(a!, b!, wide + 0.15))) continue;
				// The stadium's own ground and the way to its gates.
				if (atStadium(x, z, 7)) continue;
				if (ends.some(([a, b]) => !free(near, a!, b!, wide + 1.02))) continue;
				// A bus comes to the kerb at its stops and needs its breadth on the way.
				if (ends.some(([a, b]) => !free(buses, a!, b!, wide + 1.7))) continue;
				// A tram is wider, and in a bend it leans over the kerb side.
				if (ends.some(([a, b]) => !free(rails, a!, b!, wide + 1.9))) continue;
				// On the inside of a bend cars come closer than along the middle of the street.
				const last = out.at(-1);
				const gap = last ? Math.hypot(last.x - x, last.z - z) - SIZE[last.kind].length / 2 : 99;
				if (gap < half + 0.4) continue;
				const [front, rear] = [ends[4]!, ends[0]!];
				const climb = (y(front[0]!, front[1]!) - y(rear[0]!, rear[1]!)) / (1.9 * half);
				const mid = (y(front[0]!, front[1]!) + y(rear[0]!, rear[1]!)) / 2;
				out.push({ x, y: mid, z, fx: dx, fy: climb, fz: dz, steer: 0, kind, seed });
			}
		yield;
	}
	return out;
}

/** Gives a body of the fleet the looks of the car that stands at a place; `own` is the car's number
 * where every car has a body for good. */
export function park(fleet: Fleet, id: number, place: Place, own = id): void {
	const { kind, seed } = place;
	// Taxis wait at their ranks, not in side streets.
	const paint = paintFor(kind, seed);
	const hex = paint.taxi ? paintOf(chance(seed, 54)) : paint.hex;
	fleet.dress(id, light(hex), 0, Math.floor(chance(seed, 86) * PLATE_COUNT), own);
	fleet.seats(id, ...seatOf(kind));
	fleet.place(id, place);
	const steer = chance(seed, 87) < 0.25 ? (chance(seed, 88) - 0.5) * 0.9 : 0;
	fleet.drive(id, LAMP.parked, chance(seed, 89) * 6, steer);
}

export class Parked {
	private readonly ids: number[];

	/** What stands on the pavement beside them; put there once the houses are known. */
	private stands?: Stands;
	/** Which of them already know the houses beside them. */
	private readonly known: Uint8Array;

	constructor(
		private readonly places: Place[],
		private readonly fleet: Fleet
	) {
		this.known = new Uint8Array(places.length);
		this.ids = places.map((place) => {
			const id = fleet.add(modelOf(place.kind, place.seed));
			park(fleet, id, place);
			return id;
		});
	}

	update(shine: Shine): void {
		if (town.walls) {
			this.stands ??= new Stands(standsBeside(this.places, town.walls), this.fleet);
			this.stands.update(shine);
		}
		for (let i = 0; i < this.ids.length; i++) {
			const [p, id] = [this.places[i]!, this.ids[i]!];
			if (!this.fleet.show(id, p.x, p.y, p.z)) continue;
			shine.put(p, LAMPS[p.kind], LAMP.parked);
			if (this.known[i] || !town.walls || !this.fleet.close(p, NEAR)) continue;
			this.known[i] = 1;
			this.fleet.beside(id, sidesOf(town.walls, p, [0, 0, 0, 0]));
		}
	}
}
