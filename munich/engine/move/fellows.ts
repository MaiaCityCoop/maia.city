// Who else is on board of a tram or a bus. People take the window seats first and the seats beside
// them later, and a few stand by the big window. A ride keeps its people for as long as it runs,
// so a film finds the same faces again, and one window seat in every car stays free.
import { chance } from '../traffic/sim/kinds';
import type { Cabin, Ride } from './ride';

export type Fellow = {
	/** The seat of the cabin's list they took, or -1 beside it. */
	seat: number;
	/** Metres to the left and ahead of the body's middle, and where they look: clockwise. */
	left: number;
	ahead: number;
	turn: number;
	stands: boolean;
	/** Which of the figures, 0 to 1, and a share for the colour of their clothes. */
	figure: number;
	cloth: number;
};

/** The most people drawn in one body. */
export const MOST = 10;
/** Metres from the window seat to the one beside it, as in things/saloon.ts. */
export const BESIDE = 0.45;

const NOBODY: readonly Fellow[] = [];
const known = new WeakMap<Ride, readonly (readonly Fellow[])[]>();

const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 65521, 7);

function fill(cabin: Cabin, seed: number, full: number): Fellow[] {
	const out: Fellow[] = [];
	const windows = cabin.seats.map((s, i) => (s.sit ? i : -1)).filter((i) => i >= 0);
	const free = windows[Math.floor(chance(seed, 1) * windows.length)];
	cabin.seats.forEach(({ at, sit }, i) => {
		if (i === free || out.length + 2 > MOST) return;
		const side = Math.sign(at[0]);
		const some = (k: number) => chance(seed, i * 8 + k);
		if (some(2) > (sit ? full : full * 0.6)) return;
		const one = (seat: number, left: number, k: number): Fellow => ({
			seat,
			left,
			ahead: at[2],
			// Whoever sits looks ahead, whoever stands looks out.
			turn: sit ? (some(k) - 0.5) * 0.12 : -side * (0.9 + some(k) * 0.9),
			stands: !sit,
			figure: some(k + 1),
			cloth: some(k + 2)
		});
		out.push(one(i, at[0], 3));
		const beside = at[0] - side * BESIDE;
		if (sit && side * beside > 0.12 && some(6) < full * 0.7) out.push(one(-1, beside, 6.5));
	});
	return out;
}

/** The people in one body of a ride. Trains bring their own. */
export function fellowsOf(ride: Ride, body: number): readonly Fellow[] {
	if (ride.kind !== 'tram' && ride.kind !== 'bus') return NOBODY;
	let list = known.get(ride);
	if (!list) {
		const seed = seedOf(ride.id);
		const full = 0.45 + 0.45 * chance(seed, 99);
		list = ride.cabins.map((cabin, k) => fill(cabin, seed * 8 + k, full));
		known.set(ride, list);
	}
	return list[body] ?? NOBODY;
}

export const taken = (ride: Ride, body: number, seat: number): boolean =>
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
