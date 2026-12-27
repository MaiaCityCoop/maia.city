// Boxes on the ground, and whether two of them touch.
import type { Pose } from '../move/ride';

/** The middle, the way it faces (unit length), and half its length and width. */
export type Slab = { x: number; z: number; fx: number; fz: number; half: number; wide: number };
export const slab = (): Slab => ({ x: 0, z: 0, fx: 0, fz: 1, half: 0, wide: 0 });

/** The box a body covers where it is posed. */
export function under(pose: Pose, body: { length: number; width: number }, out: Slab): Slab {
	const k = 1 / Math.max(Math.hypot(pose.fx, pose.fz), 1e-6);
	out.x = pose.x;
	out.z = pose.z;
	out.fx = pose.fx * k;
	out.fz = pose.fz * k;
	out.half = body.length / 2;
	out.wide = body.width / 2;
	return out;
}

/** Whether two boxes touch when the first one is `long` longer at each end and `side` wider. */
export function hitting(a: Slab, b: Slab, long = 0, side = 0): boolean {
	const [dx, dz] = [b.x - a.x, b.z - a.z];
	const [ha, wa] = [a.half + long, a.wide + side];
	const far = ha + wa + b.half + b.wide;
	if (dx * dx + dz * dz > far * far) return false;
	const cos = Math.abs(a.fx * b.fx + a.fz * b.fz);
	const sin = Math.abs(a.fx * b.fz - a.fz * b.fx);
	// Apart along one of the four sides, and they do not touch.
	if (Math.abs(dx * a.fx + dz * a.fz) > ha + b.half * cos + b.wide * sin) return false;
	if (Math.abs(dx * a.fz - dz * a.fx) > wa + b.half * sin + b.wide * cos) return false;
	if (Math.abs(dx * b.fx + dz * b.fz) > b.half + ha * cos + wa * sin) return false;
	return Math.abs(dx * b.fz - dz * b.fx) <= b.wide + ha * sin + wa * cos;
}

/** How far a point on the ground is from a box, 0 inside. */
export function gap(b: Slab, x: number, z: number): number {
	const [dx, dz] = [x - b.x, z - b.z];
	const u = Math.max(Math.abs(dx * b.fx + dz * b.fz) - b.half, 0);
	const v = Math.max(Math.abs(dx * b.fz - dz * b.fx) - b.wide, 0);
	return Math.hypot(u, v);
}
