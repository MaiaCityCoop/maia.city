// The slide: a belt takes one up into the tower as fast as others can run, one climbs the rest on
// foot, sits down on a mat of coconut and goes down round the tower and out over the boards.
import { Euler, Matrix4 } from 'three';
import type { V3 } from '../look/clay';
import { type Body, type Carrier, fence, flat, type Mate, nook, type Riding } from './kinds';
import type { Place, Room } from '../../guest/offer';
import { G, run, soft, TAU, within } from './pace';

export const SLIDE = {
	...{ core: 2.7, wide: 1.25, top: 14.5, rounds: 2.4, foot: 0.5, out: 4.6 },
	/** The belt: from where to where, and how high it brings one. */
	...{ from: [0.47, 0.25, 8] as V3, to: [0.47, 1.9, 2.6] as V3, tread: 1.55 }
} as const;
const BELT = 2.9;
const middle = SLIDE.core + 0.1 + SLIDE.wide / 2;
/** The run-out: straight on from the rim of the chute. */
const END = middle + 0.2;
/** How high one still is with `left` of the way to go: at the foot the chute evens out. */
function evens(left: number): number {
	const w = 0.13;
	const x = Math.max(left, 0);
	return (x < w ? (x * x) / 2 / w : x - w / 2) / (1 - w / 2);
}
/** A place in the chute: `t` from the top to the foot, metres from the axis and over its floor. */
export function chute(t: number, r = middle, y = 0): V3 {
	const a = -(1 - t) * SLIDE.rounds * TAU;
	return [Math.cos(a) * r, SLIDE.top * evens(1 - t) + SLIDE.foot + y, Math.sin(a) * r];
}
const ROUND = Math.hypot(middle * SLIDE.rounds * TAU, SLIDE.top);
const FAST = 6.8;
const RIDES = (2 * ROUND) / FAST;
/** Seconds of every part: waiting at the belt, up on it, up the stairs, sitting down, down, out. */
const [WAITS, HAULS, CLIMBS, SITS] = [10, 3.4, 28, 3.2] as const;
/** The chute ends level: there all of the way is ahead. */
const LEAVES = (FAST * middle * SLIDE.rounds * TAU) / ROUND;
const STOPS = (2 * SLIDE.out) / LEAVES;
const [STAYS, WALKS] = [7, 6] as const;
const PARTS = [WAITS, HAULS, CLIMBS, SITS, RIDES, STOPS, STAYS, WALKS];
export const MATS = 4;
/** The second at which the mat lies still. */
const LANDS = PARTS.slice(0, 6).reduce((a, b) => a + b, 0);
/** Long enough that nobody LANDS on whoever went before. */
const CYCLE = Math.ceil(PARTS.reduce((a, b) => a + b, 0) / MATS) * MATS;

const [DOOR, HEAD] = [(80 / 360) * TAU, (5 - SLIDE.rounds) * TAU] as const;
/** The spiral stairs in the tower: 0 at the belt, 1 at the top. */
export function stairAt(t: number, r: number = SLIDE.tread): V3 {
	const a = DOOR + (HEAD - DOOR) * t;
	const y = SLIDE.to[1] + (SLIDE.top + SLIDE.foot - SLIDE.to[1]) * t;
	return [Math.cos(a) * r, y, Math.sin(a) * r];
}

const mix = (a: V3, b: V3, t: number): V3 =>
	[0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * t) as unknown as V3;
type At = { p: V3; to: V3; sits: boolean; pace: number; lies?: number };
/** On foot from the run-out back to the belt, for whoever wants to go again. */
function walkBack(t: number): At {
	const { from, foot, out } = SLIDE;
	const at = (k: number): V3 => {
		const e = 1 - k;
		const mixed = (a: number, b: number, c: number, d: number) =>
			e * e * e * a + 3 * e * e * k * b + 3 * e * k * k * c + k * k * k * d;
		const y = foot - 0.1 + (from[1] - foot + 0.1) * k;
		return [mixed(END, END, from[0], from[0]), y, mixed(out, 7.4, 8.9, from[2])];
	};
	return { p: at(t), to: at(t + 0.02), sits: false, pace: 1.4 };
}
/** A point straight ahead in the chute, so that nothing turns at once where the run-out begins. */
function along(k: number, r: number): V3 {
	const [p, a, b] = [chute(k, r), chute(k - 0.002, r), chute(k + 0.002, r)];
	return [0, 1, 2].map((i) => p[i]! + (b[i]! - a[i]!) * 9) as unknown as V3;
}
/** Where somebody is `t` seconds after their mat was laid out, and a point ahead of them. */
export function wayDown(t: number): At {
	let u = t;
	const { from, to } = SLIDE;
	if (u < WAITS) return { p: from, to: mix(from, to, 0.1), sits: false, pace: 0 };
	u -= WAITS;
	if (u < HAULS) {
		const k = run(u, HAULS, 1, 0.7, 0.4);
		return { p: mix(from, to, k), to: mix(from, to, k + 0.1), sits: false, pace: BELT };
	}
	u -= HAULS;
	if (u < CLIMBS) {
		const k = run(u, CLIMBS, 1, 1, 1);
		// From the belt's end onto the treads, and at the top out to the mat.
		const into = soft(k * 14);
		const out = soft((k - 0.94) / 0.06);
		const on = mix(mix(to, stairAt(k), into), chute(0), out);
		const next = mix(stairAt(Math.min(k + 0.03, 1)), along(0, middle), out);
		// Still looking up the belt at first, and only then round the stairs.
		const way = mix([0, 0, -1], [next[0] - on[0], 0, next[2] - on[2]], into);
		return { p: on, to: [on[0] + way[0], on[1], on[2] + way[2]], sits: false, pace: 0.8 };
	}
	u -= CLIMBS;
	if (u < SITS)
		return { p: chute(0), to: along(0, middle), sits: true, pace: 0, lies: soft(u / SITS) };
	u -= SITS;
	if (u < RIDES) {
		const v = (FAST * u) / RIDES;
		const k = (v * u) / 2 / ROUND;
		// Out to the rim, the faster the more.
		const r = middle + 0.2 * (v / FAST) ** 2;
		// At the foot the trough opens and lies level, one sits up straight again.
		const pace = v * soft((RIDES - u) / 1.1);
		return { p: chute(k, r), to: along(k, r), sits: true, pace };
	}
	u -= RIDES;
	if (u > STOPS + STAYS) return walkBack(run(u - STOPS - STAYS, WALKS, 1, 1.2));
	u = Math.min(u, STOPS);
	const far = LEAVES * u - (LEAVES * u * u) / STOPS / 2;
	const [x, y] = [END, SLIDE.foot - 0.1 * soft(far / 2)];
	return { p: [x, y, far], to: [x, y, far + 1], sits: true, pace: 0 };
}

const ownTime = (k: number, time: number): number => within(time + (k * CYCLE) / MATS, CYCLE);
export const matAt =
	(k: number): Body['at'] =>
	(time, out) => {
		const { p, to, sits, pace, lies = 1 } = wayDown(ownTime(k, time));
		const [dx, dy, dz] = [to[0] - p[0], to[1] - p[1], to[2] - p[2]];
		const flat = Math.hypot(dx, dz) || 1;
		out.makeRotationY(Math.atan2(dx, dz));
		if (sits) {
			// Down the slope, and with the head into the bend, away from the wall.
			const e = tilt(Math.atan2(-dy, flat) * lies, soft(pace / 6.5) * 0.3);
			out.multiply(e);
		}
		return out.setPosition(...(p as [number, number, number]));
	};
const [spun, angles] = [new Matrix4(), new Euler()];
const tilt = (down: number, side: number): Matrix4 =>
	spun.makeRotationFromEuler(angles.set(down, 0, side, 'YXZ'));

/** On foot one stands: the same place, higher. */
const upright = (doors: Room['doors']): Room => {
	const place: Place = { at: [0, 0, 0], face: 0, sit: false, eye: 1.62, holds: true };
	return {
		...{ length: 0.9, width: 0.9, height: 1.9, doors, seats: [place] },
		floor: { half: 0.3, back: -0.4, front: 0.4, up: 0, ceiling: 2.4 },
		open: { front: false, back: false }
	};
};
export const climbs = (k: number, time: number): boolean => {
	const t = ownTime(k, time);
	return t < WAITS + HAULS + CLIMBS || t > LANDS + STAYS;
};
export function slideRide(): Riding {
	const list = [0, 1, 2, 3];
	const [x, y] = [END, SLIDE.foot - 0.1];
	return {
		...{ name: 'slide', kind: 'fair slide', sign: 'Himmelsrutsche' },
		carriers: list
			.filter((k) => k % 2 === 0)
			.map((k): Carrier => {
				const room = nook({
					...{ seat: [0, 0.06, 0], size: [0.8, 1.2, 1.3], deep: 0.05, turn: 1.6 },
					doors: [{ at: [0.42, 0, 0.3], wide: 0.9, side: 1, takes: 1.6 }]
				});
				const stands = upright([
					{ at: [0, 0, -0.42], wide: 0.9, side: 1, turn: Math.PI, to: 0, takes: 1.2, reach: 2 }
				]);
				return {
					...{ id: `slide ${k}`, at: matAt(k), room },
					other: (time) => (climbs(k, time) ? stands : null),
					open: (time) => {
						const t = ownTime(k, time);
						return (t > 0.3 && t < WAITS - 1.5) || (t > LANDS + 0.3 && t < LANDS + STAYS - 1.8);
					}
				};
			}),
		mates: list
			.filter((k) => k % 2)
			.map(
				(k): Mate => ({
					...{ body: { at: matAt(k) }, seat: [0, 0.06, 0], seed: 7000 + k, sure: true },
					...{ round: (time) => Math.floor((time + (k * CYCLE) / MATS) / CYCLE), pose: 'mat' },
					cheers: (time) => ownTime(k, time) > LANDS - STOPS - RIDES + 1 && ownTime(k, time) < LANDS
				})
			),
		decks: [flat([x - 1.1, x + 1.1], [0.6, 7.4], y), flat([-0.5, 1.5], [7.4, 9.1], 0.25)],
		blocks: [
			{ x: 0, z: 0, w: SLIDE.core, d: SLIDE.core, from: 0, to: 18 },
			...fence([8.4, 8.4], [-1.6, 5.2])
		],
		numbers: {
			...{ high: SLIDE.top + SLIDE.foot, pace: FAST, lasts: LANDS - WAITS },
			felt: Math.hypot(1, (FAST * FAST) / G / middle)
		},
		holds: {
			hands: { at: [0.2, 0.03, 0.36], way: [0, 0, 1], thick: 0.014 },
			feet: [0.11, 0.06, 0.86]
		},
		way: [
			[0.5, 0, 11],
			[0.5, 0, 9.6],
			[0.5, 0.25, 8.95]
		]
	};
}
