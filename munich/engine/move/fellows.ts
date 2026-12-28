// Who else is on board of a tram or a bus. Every seat, every pole and every spot by a window has
// its own row of people: one gets on, stays for some stops and gets off again, and which one it is
// follows from the vehicle, the place and the number of the stop. So the same faces ride along for
// as long as they do, a film finds them again, and one window seat in every car stays free.
import { chance } from '../people/random';
import { along, type Fellow, fill, holding, type Spot } from './crew/who';
import type { Cabin, Ride, Seat } from './ride';
import { seated } from './seated';

/** Metres from the window seat to the one beside it, as in room/seats.ts. */
export const BESIDE = 0.45;

const places = new WeakMap<Cabin['seats'], readonly Spot[]>();
const bodies = new WeakMap<Cabin['floor'], readonly Spot[]>();
/** The poles beside the doors, as room/doors.ts sets them up. */
export function polesOf(cabin: Cabin): { left: number; ahead: number }[] {
	const own = cabin.poles;
	if (own) return own.map(([left, , ahead]) => ({ left, ahead }));
	const { half } = cabin.floor;
	return cabin.doors.flatMap(({ at, wide, side }) =>
		[-1, 1].map((d) => ({ left: side * (half - 0.72), ahead: at[2] + d * (wide / 2 + 0.05) }))
	);
}

/** Metres from the hips of whoever sits to their shins. */
const LEGS = 0.42;
/** Whoever stands keeps this far from the end of the room. */
const WALL = 0.3;

/** Where nobody can stand by the doors: panes against the wind, a machine, the way out. */
function things({ doors, floor }: Cabin): Spot[] {
	const at = (left: number, ahead: number, room: number): Spot => ({
		...{ how: 'thing', seat: -1, turn: 0, left, ahead, room }
	});
	const out = doors.flatMap(({ at: [, , z], wide, side }) =>
		[-1, 1].map((end) => at(side * (floor.half - 0.2), z + end * (wide / 2 + 0.2), 0.36))
	);
	// The way out is free.
	for (const { at: here, side } of doors) out.push(at(side * (floor.half - 0.3), here[2], 0.64));
	if (doors.length === 1) {
		const { at: here, wide, side } = doors[0]!;
		const way = here[2] > 0 ? -1 : 1;
		out.push(at(side * (floor.half - 0.12), here[2] + way * (wide / 2 + 0.52), 0.48));
	}
	return out;
}

/** Every place of a cabin that somebody may have, the same list for every vehicle of its kind. */
export function placesIn(cabin: Cabin): readonly Spot[] {
	const known = places.get(cabin.seats) ?? bodies.get(cabin.floor);
	if (known) return known;
	const list: Spot[] = [];
	if (cabin.driver) {
		const [left, up, ahead] = cabin.driver;
		list.push({ how: 'driver', seat: -1, left, up, ahead, turn: 0 });
	}
	const seated = cabin.seats.filter((s) => !(s as { holds?: boolean }).holds);
	seated.forEach(({ at, sit, back, single }: Seat, seat) => {
		const side = Math.sign(at[0]);
		const [left, ahead] = [at[0], at[2]];
		if (!sit) {
			// The one beside the first door of a bus is the driver's, and legs need their room.
			const legs = seated.some(
				(s) =>
					s.sit &&
					Math.sign(s.at[0]) === side &&
					Math.abs(s.at[2] + (s.back ? -LEGS : LEGS) - ahead) < 0.42
			);
			if (ahead < cabin.floor.front - WALL && !legs)
				list.push({ how: 'stands', seat, left, ahead, turn: -side * 1.25 });
			return;
		}
		const turn = back ? Math.PI : 0;
		const of = list.length;
		list.push({ how: 'window', seat, left, ahead, turn });
		const beside = left - side * BESIDE;
		if (!single && side * beside > 0.12)
			list.push({ how: 'beside', seat: -1, left: beside, ahead, turn, of });
	});
	list.push(
		...holding(cabin.floor, polesOf(cabin), [
			...list.filter((s) => s.how !== 'driver'),
			...things(cabin)
		]),
		...along(list)
	);
	places.set(cabin.seats, list);
	bodies.set(cabin.floor, list);
	return list;
}

/** A ride as far as its passengers go; whoever offers it calls its kind by any name. */
type Whose = Pick<Ride, 'id' | 'cabins'> & { kind: string };
type Known = Map<number, readonly (readonly (Fellow | null)[])[]>;
const known = new Map<string, Known>();
const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 65521, 7);
const NOBODY: readonly (Fellow | null)[] = [];
export const peopled = (kind: string): boolean => kind === 'tram' || kind === 'bus';

/**
 * Who has which place of one body between stop `leg` - 1 and stop `leg` of its way; null where
 * nobody is. Trains bring their own people.
 */
export function placed(ride: Whose, body: number, leg = 0): readonly (Fellow | null)[] {
	if (!peopled(ride.kind)) return NOBODY;
	let legs = known.get(ride.id);
	if (!legs) {
		if (known.size > 64) known.clear();
		known.set(ride.id, (legs = new Map()));
	}
	let list = legs.get(leg);
	if (!list) {
		if (legs.size > 6) legs.clear();
		const seed = seedOf(ride.id);
		const full = 0.5 + 0.32 * chance(seed, 99);
		list = ride.cabins.map((cabin, k) => fill(placesIn(cabin), seed * 8 + k, full, leg));
		legs.set(leg, list);
	}
	return list[body] ?? NOBODY;
}

/** The leg of a ride that is under way, as whoever draws its people says. */
const now = new Map<string, number>();
export const onLeg = (id: string, leg: number): void => void now.set(id, leg);

/** The people in one body of a ride as it goes now. */
export const fellowsOf = (ride: Whose, body: number): readonly Fellow[] =>
	placed(ride, body, now.get(ride.id) ?? 0).filter((f) => f !== null && !f.drives) as Fellow[];

export const taken = (ride: Whose, body: number, seat: number): boolean =>
	fellowsOf(ride, body).some((f) => f.seat === seat);

/** Keeps somebody who walks through the car at arm's length from those who stand. */
export function makeWay(r: { ride: Ride; body: number; left: number; ahead: number }): void {
	for (const f of fellowsOf(r.ride, r.body)) {
		if (!f.stands) continue;
		const [dl, da] = [r.left - f.left, r.ahead - f.ahead];
		const d = Math.hypot(dl, da);
		if (d >= ROOM) continue;
		// Always round them on the side of the aisle, never into the wall behind them.
		const k = d > 0.01 ? ROOM / d : 0;
		r.left = k ? f.left + dl * k : f.left - Math.sign(f.left) * ROOM;
		r.ahead = k ? f.ahead + da * k : f.ahead;
	}
}
const ROOM = 0.55;
seated({ taken, makeWay });
