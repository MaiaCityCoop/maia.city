// Free seats for a walker, told in the plain words of engine/guest/offer.ts: a thing that stands
// still, with one place in it and one way in, from the front. Whoever walks along a row and presses
// the key sits down there and looks at the pitch; the same key lets them get up again.
//
//   offers.push(stadiumSeats)          engine/guest/index.ts, beside the boats
//   yards.push(stadiumSeats.throng)    and whoever has a place is nobody one walks through
import type { Offer, Offers, Room } from '../guest/offer';
import { placesNear } from './near';
import { CENTRE, LEVEL, looks, toCity, toStadium, TURN } from './plan/frame';
import { GATES } from './plan/ground';
import { EYES, type Place } from './plan/places';
import { onTurf, Throng, turf } from './throng';

const [REACH, MOST] = [170, 6];
/** Metres to a seat that is meant: nobody runs seven metres for one. */
const ARM = 2.5;
/** Less than from one row to the next. */
const STEP = 0.2;

/**
 * One seat. Its sill is the lip of the seat: one stands before it on one's own row, a hand's breadth
 * from its front edge, lets oneself down, and gets up on the same spot.
 */
const ROOM: readonly Room[] = [
	{
		...{ length: 0.02, width: 0.48, height: 1.3 },
		floor: { half: 0.2, back: -0.2, front: 0.2, up: 0, ceiling: 2.4 },
		doors: [{ at: [0, 0, -0.15], wide: 0.5, side: 1, turn: 0, to: 0, takes: 1.1, gap: 0.04 }],
		seats: [{ at: [0, 0, -0.04], face: 0, sit: true, single: true, eye: EYES.seat }],
		open: { front: false, back: false }
	}
];

function offerOf(p: Place): Offer {
	const [x, z] = toCity(p.x, p.z);
	// The stadium's headings, turned on into the city's.
	const [fx, fz] = looks(p.face + TURN);
	const line = `Block ${p.block}, Reihe ${p.row + 1}, Platz ${p.n + 1}`;
	return {
		id: `seat ${p.stand} ${p.row} ${p.n}`,
		kind: 'seat',
		cabins: ROOM,
		pose(_time, _body, out) {
			Object.assign(out, { x, y: LEVEL + p.y, z, fx, fy: 0, fz, steer: 0, lean: 0 });
			return true;
		},
		trip(_time, out) {
			Object.assign(out, { line, to: '', stop: '', speed: 0, doors: 1, side: 0 });
		},
		open: () => true
	};
}

/** The seats near somebody, made only when somebody is near. */
export class Seating implements Offers {
	readonly throng = new Throng();
	/** The same seat is the same thing for as long as the city runs. */
	private readonly made = new Map<string, Offer>();
	private readonly list: Place[] = [];

	to(time: number, hour: number): void {
		this.throng.to(time, hour);
	}

	near(_time: number, x: number, y: number, z: number, r: number, out: Offer[]): number {
		if (Math.hypot(x - CENTRE[0], z - CENTRE[1]) > REACH) return 0;
		const [a, b] = toStadium(x, z);
		turf.inside = onTurf(a, y - LEVEL, b);
		const reach = Math.min(r, ARM);
		const found: { p: Place; far: number }[] = [];
		for (const p of placesNear(a, b, reach, this.list)) {
			if (p.kind !== 'seat' || !this.throng.spare(p)) continue;
			// From one's own row and from the front: nobody climbs over the back of a seat.
			const [fx, fz] = looks(p.face);
			const before = (a - p.x) * fx + (b - p.z) * fz;
			if (before < 0 || Math.abs(LEVEL + p.y - y) > STEP) continue;
			const far = Math.hypot(p.x - a, p.z - b);
			if (far < reach) found.push({ p, far });
		}
		found.sort((c, d) => c.far - d.far);
		const n = Math.min(found.length, MOST);
		for (let i = 0; i < n; i++) out[i] = this.offer(found[i]!.p);
		return n;
	}

	private offer(p: Place): Offer {
		const name = `${p.stand} ${p.row} ${p.n}`;
		let offer = this.made.get(name);
		if (!offer) this.made.set(name, (offer = offerOf(p)));
		return offer;
	}
}

/**
 * On a day without football that is every seat; when it is sold out, those that nobody has a ticket
 * for (crowd/folk.ts keeps them free).
 */
export const stadiumSeats = new Seating();

/** On the pavement of Grünwalder Straße before the gate to the covered stand, looking in. */
export function beforeGate(): { x: number; y: number; z: number; yaw: number } {
	const gate = GATES.find(({ name }) => name === 'NORD')!;
	const [ix, iz] = looks(gate.in);
	const [x, z] = toCity(gate.x - ix * 5, gate.z - iz * 5);
	return { x, y: LEVEL, z, yaw: gate.in + TURN };
}
