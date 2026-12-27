// The places that are kept free in the tents, told in the plain words of engine/guest/offer.ts: one
// walks along the aisle to the end of a bench, the key sits one down there, and from then on it
// orders, clinks and drinks (tab.ts). Whoever wants to get up again just walks off.
//
//   offers.push(tentSeats)          engine/guest/index.ts, beside the seats of the stadium
//   yards.push(tentSeats.throng)    and nobody walks through a waitress
import type { HeightAt } from '../../../city/height';
import type { Offer, Offers, Room } from '../../guest/offer';
import { BENCH } from '../inside/measure';
import {
	cityToHall,
	type Hall,
	hallOf,
	hallToCity,
	headingOf,
	type Place,
	placesOf,
	tentAt
} from '../inside/plan';
import { type Tent, toField } from '../site';
import './hand';
import { tab } from './tab';
import { Throng } from './throng';

/** From the bench to the eyes of whoever sits there and leans a little to the table. */
export const EYES = BENCH.high + 0.77;
const LEANS = 0.07;
/** Metres from which a place is meant, and how much higher or lower it may be. */
const [ARM, LEVEL] = [2.4, 0.5] as const;
const MOST = 4;

export type Seat = { tent: Tent; hall: Hall; place: Place; offer: Offer };

/** A place and the opening beside it, halfway to where one stands in the aisle. */
function roomOf(p: Place): Room {
	const [fx, fz] = [Math.sin(p.face), Math.cos(p.face)];
	const [x, z] = p.from!;
	const [dx, dz] = [x - p.x, z - p.z];
	// To the left of somebody who looks along `face`, and ahead.
	const [left, ahead] = [dx * fz - dz * fx, dx * fx + dz * fz];
	const far = Math.hypot(left, ahead);
	const sill = Math.max(far - 0.54, 0.08) / far;
	return {
		...{ length: 0.1, width: 0.1, height: 1.4 },
		floor: { half: 0.2, back: -0.2, front: 0.2, up: 0, ceiling: 2.2 },
		doors: [
			{
				...{ at: [left * sill, 0, ahead * sill], wide: 0.6, side: 1, to: 0 },
				...{ turn: Math.atan2(left, ahead), takes: 1.3, gap: 0.05 }
			}
		],
		seats: [{ at: [0, 0, LEANS], face: 0, sit: true, single: true, eye: EYES, turn: 2.2 }],
		open: { front: false, back: false }
	};
}

/** All halls at once; the numbers of a hall are only worked out when somebody is in it. */
export class TentSeats implements Offers {
	readonly throng = new Throng(() => this.there());
	/** Whether the fair stands, and the ground under it: engine/wiesn/index.ts says so. */
	private there: () => boolean = () => false;
	private height: HeightAt = () => 0;
	private hour = 0;
	private readonly made = new Map<Hall, Seat[]>();

	opens(height: HeightAt, there: () => boolean): void {
		this.height = height;
		this.there = there;
		this.made.clear();
		this.throng.height = height;
	}

	to(time: number, hour: number): void {
		this.hour = hour;
		this.throng.to(time, hour);
	}

	/** The free places of a hall, each as something to sit down in. */
	seatsOf(tent: Tent): Seat[] {
		const hall = hallOf(tent);
		let all = this.made.get(hall);
		if (!all) {
			const land = this.height(...hallToCity(tent, 0, 0));
			all = placesOf(hall)
				.filter((p) => p.free && p.from)
				.map((place) => ({ tent, hall, place, offer: this.offer(hall, place, land) }));
			this.made.set(hall, all);
		}
		return all;
	}

	private offer(hall: Hall, p: Place, land: number): Offer {
		const [x, z] = hallToCity(hall.tent, p.x, p.z);
		const way = headingOf(hall.tent, p.face);
		const [fx, fz] = [Math.sin(way), -Math.cos(way)];
		const line = `${hall.tent.name}, table ${p.table + 1}`;
		return {
			id: `bench ${hall.n} ${p.table} ${p.bench} ${p.seat}`,
			kind: 'bench',
			cabins: [roomOf(p)],
			pose(_time, _body, out) {
				Object.assign(out, { x, y: land + p.y, z, fx, fy: 0, fz, steer: 0, lean: 0 });
				return true;
			},
			trip(_time, out) {
				Object.assign(out, { line, to: '', stop: '', speed: 0, doors: 1, side: 0 });
			},
			open: () => true,
			asks: (time) => tab.asks(p, time, this.hour),
			does: (word, time) => tab.does(word, hall, p, time)
		};
	}

	near(_time: number, x: number, y: number, z: number, r: number, out: Offer[]): number {
		if (!this.throng.over(x, z)) return 0;
		const tent = tentAt(...toField(x, z), 0);
		if (!tent) return 0;
		const [u, v] = cityToHall(tent, x, z);
		const up = y - this.height(...hallToCity(tent, 0, 0));
		const reach = Math.min(r, ARM);
		const found: { offer: Offer; far: number }[] = [];
		for (const { place, offer } of this.seatsOf(tent)) {
			if (Math.abs(place.y - up) > LEVEL) continue;
			const far = Math.hypot(place.from![0] - u, place.from![1] - v);
			if (far < reach) found.push({ offer, far });
		}
		found.sort((a, b) => a.far - b.far);
		const n = Math.min(found.length, MOST);
		for (let i = 0; i < n; i++) out[i] = found[i]!.offer;
		return n;
	}
}

export const tentSeats = new TentSeats();
