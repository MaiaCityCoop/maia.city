// A drive through the streets by oneself: as fast as they allow, and at a red light one stops at
// the line and waits for green. Written as acts (script.ts), so it is known before it begins.
import type { Plan } from '../traffic/network/plan';
import { GREEN } from '../traffic/network/signals';
import { drive, whenAt } from './pace';
import type { Route, Shift } from './route';
import type { Drive, Stand } from './script';

/** Metres before the line at which the front stands, and seconds from green to setting off. */
const BEFORE = 0.4;
const WAKES = 0.9;
/** Longer than a whole round of the lights nobody waits. */
const ROUND = 90;

export type Way = {
	plan: Plan;
	route: Route;
	shift: Shift | null;
	/** The most this body can do, m/s. */
	top: number;
};
/** Metres along the route, and metres a second there. */
export type Point = readonly [u: number, v: number];

/** The first line on the way that is passed before its light is green, or null. */
function red({ plan, route }: Way, act: Drive): { u: number; path: number } | null {
	const { table, from } = act;
	for (let i = 0; i < route.paths.length - 1; i++) {
		const path = route.paths[i]!;
		if (path >= plan.lanes) continue;
		const u = route.from[i]! + plan.stop[path]!;
		if (u <= table.u[0]! + 0.01) continue;
		if (u >= table.u.at(-1)!) return null;
		if (plan.signals.ofLane(path, from + whenAt(table, u)) !== GREEN)
			return { u: u - BEFORE, path };
	}
	return null;
}

/** The second from which on a lane has had green for a moment. */
function green({ plan }: Way, path: number, time: number): number {
	for (let t = time; t < time + ROUND; t += 0.5)
		if (plan.signals.ofLane(path, t) === GREEN) return t + WAKES;
	return Infinity;
}

/** From `a` at `time` to `b`, with every light on the way; null where it cannot be done. */
export function onOwn(way: Way, a: Point, b: Point, time: number): (Drive | Stand)[] | null {
	const { plan, route, shift, top } = way;
	const acts: (Drive | Stand)[] = [];
	let [at, from] = [a, time];
	for (let n = 0; n < 6; n++) {
		const whole = drive(plan, route, at, b, top);
		if (!whole) return null;
		const act: Drive = {
			...{ does: 'drive', route, from, to: from + whole.lasts, table: whole, shift }
		};
		const stop = red(way, act);
		if (!stop) return [...acts, act];
		const until = halt(way, at, stop, from, acts);
		if (until === null) return null;
		[at, from] = [[stop.u, 0], until];
	}
	return null;
}

/** Up to a red light and there until it is green: adds both to `acts`, gives back the second. */
export function halt(
	way: Way,
	at: Point,
	{ u, path }: { u: number; path: number },
	from: number,
	acts: (Drive | Stand)[]
): number | null {
	const { plan, route, shift, top } = way;
	const table = drive(plan, route, at, [u, 0], top);
	if (!table) return null;
	const there = from + table.lasts;
	const until = green(way, path, there);
	if (until === Infinity) return null;
	acts.push({ does: 'drive', route, from, to: there, table, shift });
	acts.push({ does: 'stand', route, from: there, to: until, u, shift });
	return until;
}

/**
 * From standing at `a`, not before `time`, so as to be at `b` exactly at the second `by`. One
 * waits where one stands, or, with red lights on the way, at the last of them.
 */
export function onTime(way: Way, a: Point, b: Point, time: number, by: number) {
	const { plan, route, shift, top } = way;
	const whole = drive(plan, route, a, b, top);
	if (!whole || by - whole.lasts < time) return null;
	const from = by - whole.lasts;
	const act: Drive = { does: 'drive', route, from, to: by, table: whole, shift };
	if (!red(way, act)) return [act];
	// The last line before the end is where one waits for the right moment.
	for (let i = route.paths.length - 2; i >= 0; i--) {
		const path = route.paths[i]!;
		const u = route.from[i]! + (plan.stop[path] ?? 0) - BEFORE;
		if (path >= plan.lanes || u <= a[0] + 12 || u >= b[0] - 6) continue;
		if (!plan.net.graph.junctions[plan.net.lanes[path]!.to]?.signalled) continue;
		const last = drive(plan, route, [u, 0], b, top);
		if (!last) continue;
		const go = by - last.lasts;
		if (plan.signals.ofLane(path, go) !== GREEN) return null;
		const first = onOwn(way, a, [u, 0], time);
		const there = first?.at(-1)?.to ?? Infinity;
		if (!first || there > go) return null;
		first.push({ does: 'stand', route, from: there, to: go, u, shift });
		first.push({ does: 'drive', route, from: go, to: by, table: last, shift });
		return red(way, first.at(-1) as Drive) ? null : first;
	}
	return null;
}
