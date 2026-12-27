// The way one vehicle takes through the network, measured by the metres it has driven, and a body
// on it that may keep to the right of it: how a car pulls in at the kerb and out again. Both axles
// follow the same curve on the ground, so nobody slides sideways.
import type { Spot } from '../traffic/network/paths';
import type { Plan } from '../traffic/network/plan';
import type { Pose } from '../move/ride';
import type { Ahead } from './ahead';

/** Paths one after the other, and the metres driven at which each begins. */
export type Route = {
	paths: number[];
	from: number[];
	/** The last step up to which it is known. */
	upto: number;
};

/** The way of vehicle `i` from the step `from` on, as far as it is known. */
export function routeOf(ahead: Ahead, i: number, from: number, to = ahead.last): Route {
	const route: Route = { paths: [], from: [], upto: from - 1 };
	const { now, plan } = ahead.world;
	const path = ahead.path(from, i);
	if (path !== -1 && from === now.clock[0]) {
		// What it left behind still carries its rear axle.
		let back = ahead.run(from, i) - ahead.s(from, i);
		for (const past of [now.past[i]!, now.past2[i]!]) {
			if (past === -1 || hidden(plan, past)) break;
			back -= plan.paths.length[past]!;
			route.paths.unshift(past);
			route.from.unshift(back);
		}
	}
	follow(ahead, route, i, to);
	return route;
}

/** Adds what has become known since of the way of the same vehicle. */
export function follow(ahead: Ahead, route: Route, i: number, to = ahead.last): void {
	const { plan } = ahead.world;
	const first = route.upto + 1;
	for (let n = Math.max(first, ahead.first); n <= to; n++) {
		const path = ahead.path(n, i);
		// Out of the world it is somebody else when it comes back.
		if (path === -1) break;
		const last = route.paths.at(-1);
		if (path !== last) {
			// Between two steps it may have crossed a very short path.
			if (last !== undefined) bridge(plan, route, last, path);
			route.paths.push(path);
			route.from.push(ahead.run(n, i) - ahead.s(n, i));
		}
		route.upto = n;
	}
}

export const hidden = (plan: Plan, path: number): boolean =>
	path >= plan.lanes && path < plan.rails && plan.net.links[path - plan.lanes]!.junction === -2;

function bridge(plan: Plan, route: Route, last: number, path: number): void {
	if (last < plan.lanes || path >= plan.lanes) return;
	const between = plan.net.links[last - plan.lanes]!.b;
	if (between === path) return;
	route.paths.push(between);
	route.from.push(route.from.at(-1)! + plan.paths.length[last]!);
}

/**
 * The place at `u` metres driven, of a body whose front is at `front`. Nothing hangs back through
 * the rim of the drawn world: the lane goes straight on behind it, as it does in the traffic.
 */
export function along(plan: Plan, { paths, from }: Route, u: number, out: Spot, front = u): Spot {
	let k = paths.length - 1;
	while (k > 0 && front < from[k]!) k--;
	while (k > 0 && u < from[k]! && !hidden(plan, paths[k - 1]!)) k--;
	return plan.paths.at(paths[k]!, u - from[k]!, out);
}

/** Leaving the lane to the right: from nothing at `from` to `wide` metres, `long` metres later. */
export type Shift = { from: number; long: number; wide: number; back: boolean };

/** Metres to the right of the lane at `u`. */
export function aside(shift: Shift | null, u: number): number {
	if (!shift) return 0;
	const t = Math.min(Math.max((u - shift.from) / shift.long, 0), 1);
	const s = t * t * t * (t * (t * 6 - 15) + 10);
	return shift.wide * (shift.back ? 1 - s : s);
}

/** What a body needs to stand on its wheels. */
export type Wheelbase = { length: number; nose: number; base: number };

const front: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
const rear: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

function axle(
	plan: Plan,
	route: Route,
	u: number,
	shift: Shift | null,
	out: Spot,
	bumper: number
): void {
	along(plan, route, u, out, bumper);
	const off = aside(shift, u);
	// Right of a heading (dx, dz) is (-dz, dx).
	const [x, z] = [out.x - out.dz * off, out.z + out.dx * off];
	out.x = x;
	out.z = z;
}

/** The body whose front bumper is at `u`. With no shift it is the very pose the traffic draws. */
export function bodyAt(
	plan: Plan,
	route: Route,
	u: number,
	size: Wheelbase,
	shift: Shift | null,
	out: Pose
): Pose {
	axle(plan, route, u - size.nose, shift, front, u);
	axle(plan, route, u - size.nose - size.base, shift, rear, u);
	const [dx, dy, dz] = [front.x - rear.x, front.y - rear.y, front.z - rear.z];
	const d = Math.hypot(dx, dy, dz) || 1;
	out.fx = dx / d;
	out.fy = dy / d;
	out.fz = dz / d;
	// Where the front axle is going, against where the body points: that is the steering.
	const slope = shift
		? (aside(shift, u - size.nose + 0.2) - aside(shift, u - size.nose - 0.2)) / 0.4
		: 0;
	const [wx, wz] = [front.dx - front.dz * slope, front.dz + front.dx * slope];
	const turn = (wx * out.fz - wz * out.fx) / Math.hypot(wx, wz);
	out.steer = Math.asin(Math.min(Math.max(turn, -0.6), 0.6));
	const middle = size.nose + size.base / 2 - size.length / 2;
	out.x = (front.x + rear.x) / 2 + out.fx * middle;
	out.y = (front.y + rear.y) / 2 + out.fy * middle;
	out.z = (front.z + rear.z) / 2 + out.fz * middle;
	out.lean = 0;
	return out;
}
