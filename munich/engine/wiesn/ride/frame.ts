// From a matrix to the plain pose the walker knows, and the head of somebody who is turned upside
// down: with a loop or a steep drop the way a seat heads flips over, and the eyes must not.
import { type Matrix4, Vector3 } from 'three';
import type { Pose } from '../../move/ride';

/** The pose that puts every place of a body where the matrix puts it. */
export function poseOfMatrix({ elements: e }: Matrix4, out: Pose): Pose {
	const [fx, fy, fz] = [e[8]!, e[9]!, e[10]!];
	const k = 1 / Math.max(Math.hypot(fx, fz), 1e-6);
	const [lx, lz] = [fz * k, -fx * k];
	const [ux, uy, uz] = [fy * lz, fz * lx - fx * lz, -fy * lx];
	const [yx, yy, yz] = [e[4]!, e[5]!, e[6]!];
	Object.assign(out, { x: e[12]!, y: e[13]!, z: e[14]!, fx, fy, fz, steer: 0 });
	out.lean = Math.atan2(yx * lx + yz * lz, yx * ux + yy * uy + yz * uz);
	return out;
}

const [ahead, up, side, over] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
/** Where eyes look that are turned by `yaw` (clockwise) and `pitch` in a body, as the one camera
 * counts it: exact for every way a body can lie, also on its head. */
export function headIn(
	p: Pose,
	yaw: number,
	pitch: number,
	out: { yaw: number; pitch: number; roll: number }
): void {
	const k = 1 / Math.max(Math.hypot(p.fx, p.fz), 1e-6);
	const [c, s] = [Math.cos(p.lean ?? 0), Math.sin(p.lean ?? 0)];
	side.set(p.fz * k, 0, -p.fx * k);
	ahead.set(p.fx, p.fy, p.fz);
	over.crossVectors(ahead, side);
	up.copy(over).multiplyScalar(c).addScaledVector(side, s);
	side.multiplyScalar(c).addScaledVector(over, -s);
	const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
	// The eyes' own axes: ahead, up, and to the left.
	const look = over
		.copy(ahead)
		.multiplyScalar(cy * cp)
		.addScaledVector(side, -sy * cp);
	look.addScaledVector(up, sp);
	const left = side.multiplyScalar(cy).addScaledVector(ahead, sy);
	const flat = Math.hypot(look.x, look.z);
	if (flat > 1e-4) out.yaw = Math.atan2(look.x, -look.z);
	out.pitch = Math.asin(Math.min(Math.max(look.y, -1), 1));
	const [ry, ru] = [Math.cos(out.yaw), Math.sin(out.yaw)];
	const crown = -(left.y * Math.cos(out.pitch)) + Math.sin(out.pitch) * (left.x * ru - left.z * ry);
	out.roll = -Math.atan2(crown, -(left.x * ry + left.z * ru));
}
