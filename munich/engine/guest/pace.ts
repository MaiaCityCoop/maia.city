// How fast somebody drives along a way by themselves: as the streets allow, slower round a corner,
// and so that they arrive at its end with the speed they need there. Worked out once, before the
// drive begins, and kept as a table of metres by the second.
import type { Plan } from '../traffic/network/plan';
import type { Route } from './route';

/** Seconds between two entries. */
export const TICK = 0.2;
/** Pulling away and braking of somebody with a guest beside them, m/s². */
const PULL = 1.8;
const BRAKE = 1.9;
/** Nobody drives faster than this share of what the street and its bends allow. */
const SHARE = 0.92;

/** Metres driven and speed at every tick. The last entry is the end. */
export type Table = { u: number[]; v: number[]; lasts: number };

/** Gently at first, less the faster one goes. */
const pull = (v: number, most: number) => most * Math.min(0.45 + v / 2, 1) * (1 - (v / 24) ** 2);
/** Gently again just before the wheels stand still. */
const brake = (v: number, most: number) => most * Math.min(0.4 + v / 3, 1);

function limit(plan: Plan, { paths, from }: Route, u: number, top: number): number {
	let k = paths.length - 1;
	while (k > 0 && u < from[k]!) k--;
	return Math.min(plan.paths.speedAt(paths[k]!, Math.max(u - from[k]!, 0)) * SHARE, top);
}

/**
 * From `u0` with speed `v0` to `u1` with speed `v1`; null when the way is too short for it.
 * `top` is the most this body can do.
 */
export function drive(
	plan: Plan,
	route: Route,
	[u0, v0]: readonly [number, number],
	[u1, v1]: readonly [number, number],
	top = 60
): Table | null {
	const n = Math.max(Math.ceil((u1 - u0) / 0.8), 2);
	const step = (u1 - u0) / n;
	if (!(step > 0.05)) return null;
	const v = new Array<number>(n + 1);
	for (let i = 0; i <= n; i++) {
		// Whoever comes in a little too fast slows down first.
		const late = Math.sqrt(Math.max(v0 * v0 - 2 * BRAKE * i * step, 0));
		v[i] = Math.max(limit(plan, route, u0 + i * step, top), Math.min(late, v0));
	}
	v[0] = v0;
	for (let i = 1; i <= n; i++) {
		const a = pull(v[i - 1]!, PULL);
		v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 2 * a * step));
	}
	if (v[n]! < v1 - 0.05) return null;
	v[n] = v1;
	for (let i = n - 1; i >= 0; i--)
		v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * brake(v[i + 1]!, BRAKE) * step));
	return v[0]! < v0 - 0.05 ? null : timed(v, u0, step);
}

/** Turns speeds by the metre into metres by the second. */
function timed(v: number[], u0: number, step: number): Table | null {
	const at = [0];
	for (let i = 1; i < v.length; i++) {
		const both = v[i - 1]! + v[i]!;
		if (both < 0.02) return null;
		at.push(at[i - 1]! + (2 * step) / both);
	}
	const lasts = at.at(-1)!;
	const out: Table = { u: [], v: [], lasts };
	for (let t = 0, i = 0; ; t += TICK) {
		const now = Math.min(t, lasts);
		while (i < v.length - 2 && at[i + 1]! < now) i++;
		const [a, b, span] = [v[i]!, v[i + 1]!, at[i + 1]! - at[i]!];
		const s = now - at[i]!;
		out.u.push(u0 + i * step + a * s + ((b - a) / span) * 0.5 * s * s);
		out.v.push(a + ((b - a) * s) / span);
		if (now === lasts) return out;
	}
}

/** Metres driven at `t` seconds: a smooth curve through the table that keeps its speeds. */
export function driven({ u, v, lasts }: Table, t: number): number {
	const now = Math.min(Math.max(t, 0), lasts);
	const i = Math.min(Math.floor(now / TICK), u.length - 2);
	const span = i === u.length - 2 ? Math.max(lasts - i * TICK, 1e-6) : TICK;
	const k = (now - i * TICK) / span;
	const [k2, k3] = [k * k, k * k * k];
	return (
		u[i]! * (2 * k3 - 3 * k2 + 1) +
		v[i]! * span * (k3 - 2 * k2 + k) +
		u[i + 1]! * (3 * k2 - 2 * k3) +
		v[i + 1]! * span * (k3 - k2)
	);
}

export function speed({ u, v, lasts }: Table, t: number): number {
	const now = Math.min(Math.max(t, 0), lasts);
	const i = Math.min(Math.floor(now / TICK), u.length - 2);
	const span = i === u.length - 2 ? Math.max(lasts - i * TICK, 1e-6) : TICK;
	return v[i]! + (v[i + 1]! - v[i]!) * Math.min((now - i * TICK) / span, 1);
}

/** The second at which a table has come to `at` metres. */
export function whenAt({ u, lasts }: Table, at: number): number {
	let i = 0;
	while (i < u.length - 1 && u[i + 1]! < at) i++;
	if (i >= u.length - 1) return lasts;
	const k = (at - u[i]!) / Math.max(u[i + 1]! - u[i]!, 1e-6);
	return Math.min((i + Math.min(Math.max(k, 0), 1)) * TICK, lasts);
}
