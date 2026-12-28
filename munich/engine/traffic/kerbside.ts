// The cars at the kerbs of a small city, and what people have left beside them. Where all of them
// stand is known from the beginning; a body has who stands around the eye. A car that somebody
// drives keeps its body: wherever it goes, the eye is there.
import { LAMPS, modelOf } from './drive';
import type { Fleet } from './fleet';
import { sidesOf, town } from './look/beside';
import { LAMP } from './look/material';
import type { Shine } from './look/shine';
import { NEAR, type Place, park } from './parked';
import { leave, SHOWN, SPOTS, type Stand, standsBeside } from './stand';
import { Bodies } from './bodies';

/** Cars and things on the pavement that have a body at a time: more than stand anywhere in the ring
 * and in the strip behind it (gates/stream-moving.test.ts). */
export const [CARS, LEFT] = [1500, 200];
/** How many get their body in one picture, and how many look for the houses beside them. */
const [DRESSED, ASKS] = [150, 12];

export class Kerbside {
	/** The body of each car, or -1. */
	readonly ids: readonly number[];
	private readonly cars: Bodies;
	private readonly left: Bodies;
	private readonly things: Stand[] = [];
	/** The number of the first car in a city where all of them have a body. */
	private readonly first: number;
	/** Which bodies mirror the houses beside them, and beside which cars somebody has looked. */
	private readonly mirrors: Uint8Array;
	private readonly looked: Uint8Array;

	constructor(
		private readonly places: Place[],
		private readonly fleet: Fleet
	) {
		const bodies = (many: number) => Array.from({ length: many }, () => fleet.add('compact'));
		const hide = (id: number) => fleet.hide(id);
		this.mirrors = new Uint8Array(places.length);
		this.looked = new Uint8Array(places.length);
		const own = bodies(CARS);
		this.first = own[0]!;
		this.cars = new Bodies(places, own, fleet.ring.reach, (i, id) => this.park(i, id), hide);
		this.left = new Bodies(this.things, bodies(LEFT), SHOWN, (i, id) => this.lean(i, id), hide);
		this.ids = this.cars.ids;
	}

	/** Those who found no body; a gate looks at it. */
	get lost(): number {
		return this.cars.lost + this.left.lost;
	}

	private park(i: number, id: number): void {
		const place = this.places[i]!;
		this.fleet.turn(id, modelOf(place.kind, place.seed));
		park(this.fleet, id, place, this.first + i);
		this.mirrors[i] = 0;
	}

	private lean(i: number, id: number): void {
		this.fleet.turn(id, this.things[i]!.model);
		leave(this.fleet, id, this.things[i]!);
	}

	update(shine: Shine): void {
		const { cars, left, fleet, places, things } = this;
		cars.update(fleet.ring, DRESSED);
		let asks = ASKS;
		for (const i of cars.here) {
			const [p, id] = [places[i]!, cars.ids[i]!];
			if (asks && !this.looked[i] && town.walls && fleet.close(p, SHOWN + NEAR)) {
				asks--;
				this.looked[i] = 1;
				for (const it of standsBeside([p], town.walls)) left.add(it);
			}
			if (!fleet.show(id, p.x, p.y, p.z)) continue;
			shine.put(p, LAMPS[p.kind], LAMP.parked);
			if (!asks || this.mirrors[i] || !town.walls || !fleet.close(p, NEAR)) continue;
			asks--;
			this.mirrors[i] = 1;
			fleet.beside(id, sidesOf(town.walls, p, [0, 0, 0, 0]));
		}
		left.update(fleet.ring, DRESSED);
		for (const i of left.here) {
			const [s, id] = [things[i]!, left.ids[i]!];
			if (!fleet.close(s, SHOWN)) fleet.hide(id);
			else if (fleet.show(id, s.x, s.y, s.z)) shine.put(s, SPOTS[s.model]!, LAMP.parked);
		}
	}
}
