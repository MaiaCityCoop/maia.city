// Getting off and getting on, as a pure sum of the second it began: up from the seat, along the
// aisle to the door, out onto the pavement and away; or from the pavement in, to the seat and down
// on it. All places are in the frame of the body. Nobody slides: the walk is one metre a second,
// which is what the city's slowest stride covers.
import { CLIPS } from '../../people/motion/clips';
import type { Stand } from './index';
import { DOES, DONE, STEP_UP } from './poses';

export type Move = Stand & {
	does: number;
	/** Whether the hands still hold what they held in their place. */
	arms: boolean;
	there: boolean;
	done: boolean;
};
export type Point = readonly [left: number, up: number, ahead: number];

export type Way = {
	/** The place aboard: where the feet are, or the hips of whoever sits. */
	stand: Stand;
	sits: boolean;
	/** Metres the feet are off the floor while they sit. */
	lift: number;
	/** From the place aboard (or before the seat) over the sill to where they are out of sight. */
	path: readonly Point[];
	/** Metres along it up to which one waits for the doors, inside and out on the pavement. */
	waits: number;
	outside: number;
	/** Height as a share of a plain body, and what sets the beat of the body's movements. */
	scale: number;
	beat: number;
};

/** Metres a second for a body of plain size: the slowest stride in the seconds it is played in. */
export const PACE = 1;
const TAU = Math.PI * 2;

/** The next second at which a movement of so many seconds begins anew for this body. */
export function onBeat(time: number, does: number, beat: number): number {
	const { round } = CLIPS[does]!;
	const phase = time / round + beat;
	return time + (Math.ceil(phase - 1e-4) - phase) * round;
}

const lengths = (path: readonly Point[]): number[] => {
	const at = [0];
	for (let i = 1; i < path.length; i++) {
		const [p, q] = [path[i - 1]!, path[i]!];
		at.push(at[i - 1]! + Math.hypot(q[0] - p[0], q[2] - p[2]));
	}
	return at;
};
export const longOf = (path: readonly Point[]): number => lengths(path).at(-1)!;

/** A point so many metres along a path. */
export function along(path: readonly Point[], metres: number): Point {
	const at = lengths(path);
	let i = 1;
	while (i < at.length - 1 && at[i]! < metres) i++;
	const [a, b] = [path[i - 1]!, path[Math.min(i, path.length - 1)]!];
	const span = (at[i] ?? 0) - at[i - 1]!;
	const t = span > 0 ? Math.min(Math.max((metres - at[i - 1]!) / span, 0), 1) : 0;
	return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Where one looks who is so far along: a little ahead, so that a corner is taken round. */
function heads(path: readonly Point[], metres: number, back: boolean): number {
	const long = longOf(path);
	const [a, b] = [Math.max(metres - 0.16, 0), Math.min(metres + 0.24, long)];
	const [p, q] = [along(path, a), along(path, b)];
	const [dx, dz] = back ? [p[0] - q[0], p[2] - q[2]] : [q[0] - p[0], q[2] - p[2]];
	return Math.atan2(dx, -dz);
}

/** From one heading to another, the short way round. */
export const turned = (from: number, to: number, share: number): number => {
	const gap = ((((to - from + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
	return from + gap * Math.min(Math.max(share, 0), 1);
};

const set = (out: Move, p: Point, heading: number, does: number, arms: boolean): Move => {
	[out.x, out.y, out.z] = p;
	return Object.assign(out, { heading, does, arms, there: true, done: false });
};

export const newMove = (): Move => ({
	...{ x: 0, y: 0, z: 0, heading: 0, does: 0, arms: true, there: false, done: true }
});

/** Before the seat, on the feet that were under it. */
export function before({ x, y, z, heading }: Stand, scale: number): Point {
	return [x + Math.sin(heading) * STEP_UP * scale, y, z - Math.cos(heading) * STEP_UP * scale];
}

/** Whoever gets off: `from` is the second they think of it, `opens` that of the doors or later. */
export function leaves(way: Way, from: number, opens: number, time: number, out: Move): Move {
	const { stand, sits, lift, path, waits, scale, beat } = way;
	const starts = sits ? onBeat(from, DOES.rise, beat) : from;
	const place: [number, number, number] = [stand.x, stand.y, stand.z];
	if (time < starts) return set(out, place, stand.heading, -1, true);
	const up = sits ? starts + CLIPS[DOES.rise]!.round * DONE : starts;
	if (time < up) {
		place[1] -= lift * ((time - starts) / (up - starts));
		return set(out, place, stand.heading, DOES.rise, false);
	}
	const pace = PACE * scale;
	const ready = up + waits / pace;
	const long = longOf(path);
	const first = heads(path, 0, false);
	if (time < ready) {
		const gone = (time - up) * pace;
		const to = heads(path, gone, false);
		return set(
			out,
			along(path, gone),
			turned(stand.heading, to, (time - up) / 0.5),
			DOES.walk,
			false
		);
	}
	const goes = Math.max(ready, opens);
	const door = heads(path, waits + 0.3, false);
	if (time < goes) {
		const look = waits > 0.05 ? heads(path, waits, false) : turned(stand.heading, first, 1);
		return set(
			out,
			along(path, waits),
			turned(look, door, (time - ready) / 0.8),
			DOES.stand,
			false
		);
	}
	const gone = waits + (time - goes) * pace;
	set(out, along(path, gone), heads(path, gone, false), DOES.walk, false);
	out.there = gone < long;
	out.done = !out.there;
	return out;
}

/** Whoever gets on: `from` is the second they come up, `opens` that at which it is their turn. */
export function enters(way: Way, from: number, opens: number, time: number, out: Move): Move {
	const { stand, sits, lift, path, outside, scale, beat } = way;
	const long = longOf(path);
	const pace = PACE * scale;
	const place: [number, number, number] = [stand.x, stand.y, stand.z];
	// The same path, walked from its end: `left` metres of it are still to go.
	const near = from + (long - outside) / pace;
	const goes = Math.max(near, opens);
	const on = goes + outside / pace;
	if (time < from)
		return Object.assign(set(out, along(path, long), 0, DOES.stand, false), { there: false });
	if (time < near || (time >= goes && time < on)) {
		const left = time < near ? long - (time - from) * pace : outside - (time - goes) * pace;
		const to = heads(path, left, true);
		return set(out, along(path, left), to, DOES.walk, false);
	}
	if (time < goes)
		return set(out, along(path, outside), heads(path, outside, true), DOES.stand, false);
	const came = heads(path, 0, true);
	const turns = 0.7;
	const sat = sits ? onBeat(on + turns, DOES.lower, beat) : on + turns;
	if (time < sat) {
		const here = path[0]!;
		return set(out, here, turned(came, stand.heading, (time - on) / turns), DOES.stand, false);
	}
	const down = sits ? sat + CLIPS[DOES.lower]!.round * DONE : sat;
	if (time < down) {
		place[1] -= lift * ((down - time) / (down - sat));
		return set(out, place, stand.heading, DOES.lower, false);
	}
	set(out, place, stand.heading, -1, true);
	out.done = true;
	return out;
}
