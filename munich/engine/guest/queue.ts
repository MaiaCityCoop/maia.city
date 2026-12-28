// The way into something that stands and goes by its own clock, a ride of the fair: whoever is before
// its entrance can ask for it at any second. One press, and one is walked along its way to the next
// free seat, hears how long that takes, and gets on. A step of one's own, or the key again, ends it.
import type { Walker } from '../move/walk';
import { clamp, swing, type Wish } from '../move/wish';
import { doorAt, type Found, newFound } from './doors';
import type { Entrance, Offer, Offers } from './offer';

/** Somebody who has asked for a ride and is on the way to it. */
export type Led = {
	in: Entrance;
	/** The point of the way one goes to now; past the last one stands and waits. */
	leg: number;
	/** The second at which a seat is free at the end of the way, as far as one can tell. */
	free: number;
	/** Whether the feet have rested since the press: only a new step of one's own counts. */
	rested: boolean;
	/** Seconds without getting closer, and the closest so far. */
	stuck: number;
	best: number;
};

/** Metres beside the way within which one is on it already, and from a point one has reached. */
const [ON, REACHED, LAST] = [2, 0.35, 0.16] as const;
/** Metres left from which one walks and does not run; metres a second on the way; the furthest one
 * looks ahead for a free seat, in seconds. */
const [RUNS, PACE, AHEAD] = [9, 1.6, 420] as const;
/** Radians a second the eyes turn into the way, and the seconds after which one gives up. */
const [TURNS, GIVES_UP] = [3.2, 14] as const;
const STEPS = 0.4;

const door = newFound();
let only: Offer;
const alone: readonly Offers[] = [
	{
		to() {},
		near(_time, _x, _y, _z, _r, out) {
			out.length = 0;
			return out.push(only);
		}
	}
];

/** The entrance one stands before, if there is one. */
export function entranceAt(
	offers: readonly Offers[],
	{ x, y, z }: { x: number; y: number; z: number }
): Entrance | null {
	for (const offer of offers) {
		const found = offer.enters?.(x, y, z);
		if (found) return found;
	}
	return null;
}

/** The first second from `time` on at which a seat can be taken from the end of the way. */
function freeAt(it: Entrance, time: number): number {
	const end = it.way.at(-1)!;
	only = it.offer;
	let free = time + AHEAD;
	for (let t = time; t < time + AHEAD; t++) {
		it.to(t);
		if (!it.offer.cabins.some((room, b) => room.doors.some((_, d) => it.offer.open!(t, b, d))))
			continue;
		if (!doorAt(alone, t, end, it.reach, door)) continue;
		free = t;
		break;
	}
	return free;
}

const left = (led: Led, w: Walker): number => {
	const { way } = led.in;
	let [far, x, z] = [0, w.x, w.z];
	for (let i = led.leg; i < way.length; i++) {
		far += Math.hypot(way[i]!.x - x, way[i]!.z - z);
		({ x, z } = way[i]!);
	}
	return far;
};

/** Sets out for the seat. */
export function sets(entrance: Entrance, w: Walker, time: number): Led {
	const { way } = entrance;
	let leg = 0;
	for (let i = 1; i < way.length; i++) if (besideOf(way[i - 1]!, way[i]!, w) < ON) leg = i;
	const led: Led = {
		...{ in: entrance, leg, free: 0, rested: false },
		...{ stuck: 0, best: Infinity }
	};
	led.free = freeAt(entrance, time + left(led, w) / PACE);
	entrance.to(time);
	return led;
}

/** Metres from a stretch of the way. */
export function besideOf(
	a: { x: number; z: number },
	b: { x: number; z: number },
	at: { x: number; z: number }
): number {
	const [dx, dz] = [b.x - a.x, b.z - a.z];
	const k = clamp(((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
	return Math.hypot(at.x - a.x - dx * k, at.z - a.z - dz * k);
}

/** Puts the steps of the way into the wish; false when it is over. */
export function leads(led: Led, wish: Wish, w: Walker, dt: number, time: number): boolean {
	const moves = Math.hypot(wish.ahead, wish.side) > STEPS;
	if (moves && led.rested) return false;
	led.rested ||= !moves;
	wish.ahead = wish.side = wish.fast = 0;
	const { way } = led.in;
	for (;;) {
		const to = way[led.leg];
		if (!to) break;
		const far = Math.hypot(to.x - w.x, to.z - w.z);
		if (far >= (led.leg === way.length - 1 ? LAST : REACHED)) {
			led.stuck = far < led.best - 0.01 ? 0 : led.stuck + dt;
			led.best = Math.min(led.best, far);
			walks(led, wish, w, dt, far);
			return led.stuck < GIVES_UP;
		}
		led.leg++;
		led.best = Infinity;
		led.stuck = 0;
	}
	// The one that was meant has gone without one: there is another.
	if (time > led.free + 2) {
		led.free = freeAt(led.in, time);
		led.in.to(time);
	}
	return led.in.runs();
}

function walks(led: Led, wish: Wish, w: Walker, dt: number, far: number): void {
	const to = led.in.way[led.leg]!;
	const off = swing(w.yaw, Math.atan2(to.x - w.x, w.z - to.z));
	wish.turn = clamp(off, -TURNS * dt, TURNS * dt);
	wish.tilt = 0;
	const after = off - wish.turn;
	const slow = led.leg === led.in.way.length - 1 && far < 0.7 ? 0.4 : 1;
	wish.ahead = Math.cos(after) * slow;
	// Round whoever stands in the way, to one side and then to the other.
	const round = led.stuck > 1.2 ? (Math.floor(led.stuck / 2) % 2 ? 0.8 : -0.8) : 0;
	wish.side = Math.sin(after) * slow + round;
	wish.fast = left(led, w) > RUNS ? 1 : 0;
}

/** Whether the door just found is one of the ride that was asked for. */
export const itsDoor = (led: Led, found: Found): boolean => found.ride?.id === led.in.offer.id;

/** Seconds until one sits, in fives, or nothing while one only has to go there. */
export function waits(led: Led, w: Walker, time: number): string {
	const wait = led.free - time;
	if (wait < left(led, w) / PACE + 4) return led.in.way[led.leg] ? '' : 'a moment';
	return `${Math.max(Math.round(wait / 5), 1) * 5} seconds`;
}
