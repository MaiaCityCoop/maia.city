// Where a vehicle stands: its front axle on the path ahead, its rear axle on the path behind it.
import type { Plan } from '../network/plan';
import type { Spot } from '../network/paths';
import { type Kind, SIZE } from './kinds';
import type { State } from './state';
import type { World } from './world';

/** The middle of the body on the ground and its forward direction, which may climb. */
export type Pose = {
	x: number;
	y: number;
	z: number;
	fx: number;
	fy: number;
	fz: number;
	/** How far the front wheels turn to the left, in radians. */
	steer: number;
};
export const newPose = (): Pose => ({ x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, steer: 0 });

const front: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
const rear: Spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

/** A place `s` metres along a vehicle's path; behind its start the paths driven before go on. */
function trail(plan: Plan, now: State, i: number, s: number, out: Spot): Spot {
	const path = now.path[i]!;
	// A bus has its whole way in one piece.
	if (path >= plan.rails) return plan.paths.at(path, s, out);
	if (s > plan.paths.length[path]!) {
		const then = path < plan.lanes ? now.next[i]! : plan.net.links[path - plan.lanes]!.b;
		if (then !== -1 && (path >= plan.lanes || now.granted[i]))
			return plan.paths.at(then, s - plan.paths.length[path]!, out);
	}
	if (s >= 0) return plan.paths.at(path, s, out);
	const past = now.past[i]!;
	if (past === -1 || door(plan, past)) return plan.paths.at(path, s, out);
	const back = s + plan.paths.length[past]!;
	if (back >= 0) return plan.paths.at(past, back, out);
	const past2 = now.past2[i]!;
	if (past2 === -1 || door(plan, past2)) return plan.paths.at(past, back, out);
	return plan.paths.at(past2, back + plan.paths.length[past2]!, out);
}

const door = (plan: Plan, path: number) =>
	path >= plan.lanes && path < plan.rails && plan.net.links[path - plan.lanes]!.junction === -2;

/** Metres along its path right now, between two steps. */
export function reach(world: World, i: number): number {
	const { now, into } = world;
	return now.s[i]! + Math.max(now.v[i]! * into + 0.5 * now.a[i]! * into * into, 0);
}

export function carPose(world: World, i: number, kind: Kind, out: Pose): Pose {
	const { plan, now } = world;
	const size = SIZE[kind];
	const s = reach(world, i);
	trail(plan, now, i, s - size.nose, front);
	trail(plan, now, i, s - size.nose - size.base, rear);
	return between(size.nose + size.base / 2 - size.length / 2, out);
}

/** A tram's section: both its ends hang on the rails like the joints they are. */
export function tramPose(
	world: World,
	t: number,
	section: number,
	length: number,
	out: Pose
): Pose {
	const { plan, now, into } = world;
	const path = plan.rails + now.tramRoute[t]!;
	const s = now.tramS[t]! + Math.max(now.tramV[t]! * into + 0.5 * now.tramA[t]! * into * into, 0);
	plan.paths.at(path, s - section * length, front);
	plan.paths.at(path, s - (section + 1) * length, rear);
	return between(0, out);
}

/** The body between two axles; its middle may lie a little in front of or behind theirs. */
function between(ahead: number, out: Pose): Pose {
	const dx = front.x - rear.x;
	const dy = front.y - rear.y;
	const dz = front.z - rear.z;
	const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
	out.fx = dx / d;
	out.fy = dy / d;
	out.fz = dz / d;
	const turn = front.dx * out.fz - front.dz * out.fx;
	out.steer = Math.asin(Math.min(Math.max(turn, -0.6), 0.6));
	out.x = (front.x + rear.x) / 2 + out.fx * ahead;
	out.y = (front.y + rear.y) / 2 + out.fy * ahead;
	out.z = (front.z + rear.z) / 2 + out.fz * ahead;
	return out;
}
