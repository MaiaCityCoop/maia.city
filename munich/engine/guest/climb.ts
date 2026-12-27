// Getting in and getting out as one unbroken move of the head: to the opening, under its upper
// edge, through it, and to the place behind it; and the same way back. All of it is told in the
// frame of the vehicle, so a tram that sinks on its springs takes the climb along.
import type { Local } from '../move/ride';
import { clamp, ease, swing } from '../move/wish';
import { outOf, type Way } from './offer';

/** Where a head is and where it looks: clockwise from ahead of the vehicle, and up. */
export type Head = { left: number; up: number; ahead: number; yaw: number; pitch: number };
export const newHead = (): Head => ({ left: 0, up: 0, ahead: 0, yaw: 0, pitch: 0 });

export type Climb = {
	/** Outside and inside, whichever way one goes. */
	out: Head;
	in: Head;
	/** Just before and just behind the opening, low enough for its upper edge. */
	before: Local;
	behind: Local;
	/** The shares of the way at which the head is there: evenly by their distances. */
	a: number;
	b: number;
	lasts: number;
	/** Seconds done, and whether the way is out. */
	t: number;
	leaves: boolean;
};

/** Metres a head keeps from the upper edge of an opening, and from its sides. */
const UNDER = 0.16;
const BESIDE = 0.2;
/** Metres before the sill and behind it between which one goes straight through. */
const GAP = 0.24;
/** Metres a second at most, from the seat to the pavement: nobody flies out of a door. */
const PACE = 1.8;

/** The way between a place in the street and one inside, through a door. */
export function climb(door: Way, out: Head, inside: Head, lasts: number, leaves: boolean): Climb {
	const { at, wide, high, gap = GAP } = door;
	const turn = outOf(door);
	// Out of the door, and along its sill.
	const [ol, oa] = [Math.sin(turn), Math.cos(turn)];
	const along = (h: Head) => (h.left - at[0]) * -oa + (h.ahead - at[2]) * ol;
	const half = Math.max(wide / 2 - BESIDE, 0);
	const mid = clamp((along(out) + along(inside)) / 2, -half, half);
	const top = high === undefined ? Infinity : at[1] + high - UNDER;
	const up = Math.min(top, (out.up + inside.up) / 2);
	const point = (d: number): Local => [at[0] + ol * d - oa * mid, up, at[2] + oa * d + ol * mid];
	const [before, behind] = [point(gap), point(-gap)];
	const far = (h: Head, p: Local) => Math.hypot(h.left - p[0], h.up - p[1], h.ahead - p[2]);
	const [first, last] = [far(out, before) + 0.05, far(inside, behind) + 0.05];
	const all = first + 2 * gap + last;
	const [a, b] = [first / all, 1 - last / all];
	const time = Math.max(lasts, all / PACE);
	return { out: { ...out }, in: { ...inside }, before, behind, a, b, lasts: time, t: 0, leaves };
}

/** A curve through three pieces: to the opening, straight through it, and on. */
function along({ out, in: inside, before, behind, a, b }: Climb, k: number, i: 0 | 1 | 2): number {
	const pick = (h: Head) => (i === 0 ? h.left : i === 1 ? h.up : h.ahead);
	const [p0, p1, p2, p3] = [pick(out), before[i], behind[i], pick(inside)];
	const slope = (p2 - p1) / (b - a);
	if (k <= a) return bend(p0, p1, p1 - p0, slope * a, k / a);
	if (k >= b) return bend(p2, p3, slope * (1 - b), p3 - p2, (k - b) / (1 - b));
	return p1 + slope * (k - a);
}

function bend(p: number, q: number, m: number, n: number, t: number): number {
	const [t2, t3] = [t * t, t * t * t];
	return p * (2 * t3 - 3 * t2 + 1) + m * (t3 - 2 * t2 + t) + q * (3 * t2 - 2 * t3) + n * (t3 - t2);
}

/** The head at `t` seconds of a climb. */
export function headAt(c: Climb, t: number, out: Head): Head {
	const u = ease(t / c.lasts);
	const k = c.leaves ? 1 - u : u;
	out.left = along(c, k, 0);
	out.up = along(c, k, 1);
	out.ahead = along(c, k, 2);
	// One looks where one puts the foot, and on at the end.
	const look = clamp((k - 0.15) / 0.75, 0, 1);
	const s = look * look * (3 - 2 * look);
	out.yaw = c.out.yaw + swing(c.out.yaw, c.in.yaw) * s;
	out.pitch = c.out.pitch + (c.in.pitch - c.out.pitch) * s - 0.22 * Math.sin(Math.PI * k) ** 2;
	return out;
}

/** The second at which the head passes the opening. */
export function crosses(c: Climb): number {
	const middle = (c.a + c.b) / 2;
	const at = c.leaves ? 1 - middle : middle;
	let [a, b] = [0, 1];
	for (let i = 0; i < 20; i++) {
		const t = (a + b) / 2;
		if (ease(t) < at) a = t;
		else b = t;
	}
	return a * c.lasts;
}
