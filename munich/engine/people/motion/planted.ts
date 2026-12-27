// Legs of somebody who stands: whatever the hips do, both feet stay flat where they are. Hip, knee
// and ankle follow from where the ankle has to be.
import { Euler, Matrix4, Vector3 } from 'three';
import { B, JOINT, type Pose, solve, type Turn } from './bones';

export type Foot = {
	/** Where the ankle is from below its own hip: to the right and back, metres. */
	x: number;
	z: number;
	/** How far the toes turn to the left, radians. */
	out: number;
	/** Metres the heel is off the ground, the ball of the foot still on it. */
	heel?: number;
};

const THIGH = JOINT.thighL[1] - JOINT.shinL[1];
const SHIN = JOINT.shinL[1] - JOINT.footL[1];
const BALL = 0.147;

function leg(pose: Pose, side: 'L' | 'R', { x, z, out, heel = 0 }: Foot): Pose {
	const hip = new Vector3(...JOINT[`thigh${side}`]);
	const [ax, ay, az] = JOINT[`foot${side}`];
	const pitch = -Math.asin(heel / (BALL + 0.06));
	// A lifted heel turns the ankle about the ball of the foot: up and ahead.
	const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
	const up = ay * c - BALL * s;
	const ahead = -BALL + ay * s + BALL * c;
	const at = new Vector3(ax + x - Math.sin(out) * (ahead - 0), up, az + z + Math.cos(out) * ahead);
	const hips = solve(pose)[B.hips]!;
	const to = at.applyMatrix4(hips.clone().invert()).sub(hip);
	// The knee points a quarter as far out as the toes; more would wring the front of a coat.
	const yaw = out * 0.25;
	to.applyMatrix4(new Matrix4().makeRotationY(-yaw));
	const far = Math.min(to.length(), (THIGH + SHIN) * 0.9996);
	const bend = Math.acos((THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN)) - Math.PI;
	const own = new Vector3(0, -THIGH - SHIN * Math.cos(bend), -SHIN * Math.sin(bend));
	const roll = Math.asin(Math.min(Math.max(to.x / -own.y, -1), 1));
	const high = own.y * Math.cos(roll);
	const swing = Math.atan2(to.z, to.y) - Math.atan2(own.z, high);
	const turned: Pose = {
		...pose,
		[`thigh${side}`]: [swing, yaw, roll],
		[`shin${side}`]: [bend, 0, 0]
	};
	const shin = solve(turned)[B[`shin${side}`]]!;
	const flat = new Matrix4().makeRotationFromEuler(new Euler(pitch, out, 0, 'YXZ'));
	const own_ = new Matrix4().extractRotation(shin).invert().multiply(flat);
	const e = new Euler().setFromRotationMatrix(own_, 'YXZ');
	return { ...turned, [`foot${side}`]: [e.x, e.y, e.z] as Turn };
}

/** Puts both feet where they belong under a body whose hips are already posed. */
export const planted = (pose: Pose, left: Foot, right: Foot): Pose =>
	leg(leg(pose, 'L', left), 'R', right);
