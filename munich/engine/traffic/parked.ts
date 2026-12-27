// Cars at the kerb in the side streets, where the carriageway leaves room for them.
import type { HeightAt } from '../../city/height';
import type { Fleet } from './fleet';
import { LAMP } from './look/material';
import { PLATE_COUNT } from './look/paper';
import type { Shine } from './look/shine';
import { paintOf } from './look/stuff';
import { LAMPS, light, paintFor, seatOf } from './drive';
import { parking } from './network/lanes';
import { cut, lengthOf, pointAt } from './network/line';
import { along, Near } from './network/near';
import { KERB } from './network/paths';
import type { Plan } from './network/plan';
import { carKind, chance, type Kind, SIZE } from './sim/kinds';
import type { Pose } from './sim/pose';

/** Metres left between two cars, at least, and how much more some drivers leave. */
const TIGHT = 0.65;
const LOOSE = 0.9;
/** Kept free where streets meet: nobody parks within five metres of a corner. */
const CORNER = 6;

export type Place = Pose & { kind: Kind; seed: number };

/** Every place where a car stands, on the ground and in the direction of traffic. */
export function placesToPark(
	plan: Plan,
	height: HeightAt,
	blocked: (x: number, z: number, r: number) => boolean
): Place[] {
	const [near, rails] = [new Near(), new Near()];
	for (const l of [...plan.net.lanes, ...plan.net.links])
		for (const s of along(l.line, 0)) near.add(s);
	for (const r of plan.routes) for (const s of along(r.line, 0)) rails.add(s);
	const free = (net: Near, x: number, z: number, r: number) => net.around(x, z, r).next().done;
	const out: Place[] = [];
	const y = (x: number, z: number) => height(x, z) - KERB;
	for (const e of plan.net.graph.edges) {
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
				const side = off + (chance(seed, 84) - 0.5) * 0.12;
				const [x, z] = [p[0] - dir[1] * side, p[1] + dir[0] * side];
				const turn = (chance(seed, 85) - 0.5) * 0.03;
				const [dx, dz] = [way * (dir[0] - dir[1] * turn), way * (dir[1] + dir[0] * turn)];
				const half = SIZE[kind].length / 2;
				const ends = [-0.95, -0.5, 0, 0.5, 0.95].map((k) => [x + dx * k * half, z + dz * k * half]);
				const wide = SIZE[kind].width / 2;
				if (ends.some(([a, b]) => blocked(a!, b!, wide + 0.15))) continue;
				if (ends.some(([a, b]) => !free(near, a!, b!, wide + 1.02))) continue;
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
	}
	return out;
}

export class Parked {
	private readonly ids: number[];

	constructor(
		private readonly places: Place[],
		private readonly fleet: Fleet
	) {
		this.ids = places.map((place) => {
			const { kind, seed } = place;
			const id = fleet.add(kind as Exclude<Kind, 'bus'>);
			// Taxis wait at their ranks, not in side streets.
			const paint = paintFor(kind, seed);
			const hex = paint.taxi ? paintOf(chance(seed, 54)) : paint.hex;
			fleet.dress(id, light(hex), 0, Math.floor(chance(seed, 86) * PLATE_COUNT));
			fleet.seats(id, ...seatOf(kind));
			fleet.place(id, place);
			const steer = chance(seed, 87) < 0.25 ? (chance(seed, 88) - 0.5) * 0.9 : 0;
			fleet.drive(id, LAMP.parked, chance(seed, 89) * 6, steer);
			return id;
		});
	}

	update(shine: Shine): void {
		for (let i = 0; i < this.ids.length; i++) {
			const p = this.places[i]!;
			if (this.fleet.show(this.ids[i]!, p.x, p.y, p.z)) shine.put(p, LAMPS[p.kind], LAMP.parked);
		}
	}
}
