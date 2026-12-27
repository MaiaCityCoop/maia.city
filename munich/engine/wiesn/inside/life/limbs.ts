// From a few points to a whole body: a trunk as people/motion tells it, and for each arm only where
// its palm is, where it faces and to which side the elbow goes. A litre of beer sits in the right
// palm and follows it. What comes out is one row of the table of poses.
import { Matrix4, Vector3 } from 'three';
import { B, JOINT, type Pose, solve } from '../../../people/motion/bones';
import { MUG } from './mug';

export type V3 = readonly [number, number, number];
/** One arm: the place of its palm, the way that faces, and the way the elbow points. */
export type Arm = { palm: V3; face: V3; elbow: V3 };
export type Moment = {
	pose: Pose;
	right?: Arm;
	left?: Arm;
	/** The mug: which way its handle points, and how far it is tipped towards the face. */
	mug: {
		/** The palm that holds it, or would, if it stands on the table by itself. */
		palm: V3;
		handle: V3;
		tip: number;
	};
	say: Say;
};
/** What else the shader has to know of a moment, all of it from 0 to 1. */
export type Say = {
	/** The mug stands on the table; it is at the point where the glasses meet; at the lips. */
	table: number;
	meet: number;
	drinks: number;
	/** The right hand holds it. */
	grip: number;
	/** How far the mouth is open, how far the lids are closed, how much one sways to the music. */
	mouth: number;
	lids: number;
	sway: number;
};
export const QUIET: Say = {
	...{ table: 1, meet: 0, drinks: 0, grip: 0 },
	...{ mouth: 0, lids: 0, sway: 0 }
};

const PALM: V3 = [0.182, 0.795, -0.035];
const LIPS: V3 = [0, 1.583, -0.098];
/** Tip of a mug at the lips, as the poses have it; the shader goes by how much is left in it. */
export const TIPPED = 1.05;
/** The palm lies this high at the glass, and this far from its middle. */
export const HELD = { up: 0.1, off: MUG.r + 0.014 } as const;

const v = (a: V3) => new Vector3(...a);
/** Turns the way `from` with its hinge along x into the way `to` with its hinge along `hinge`. */
function turnTo(from: Vector3, to: Vector3, hinge: Vector3): Matrix4 {
	const basis = (way: Vector3, side: Vector3) => {
		const y = way.clone().normalize();
		const x = side.clone().addScaledVector(y, -side.dot(y)).normalize();
		return new Matrix4().makeBasis(x, y, x.clone().cross(y));
	};
	return basis(to, hinge).multiply(basis(from, new Vector3(1, 0, 0)).transpose());
}
const about = (joint: V3, turn: Matrix4, at: Vector3) =>
	new Matrix4()
		.makeTranslation(at.x, at.y, at.z)
		.multiply(turn)
		.multiply(new Matrix4().makeTranslation(-joint[0], -joint[1], -joint[2]));

/** Bends one arm so that its palm comes to a place; it stretches as far as an arm can. */
function bend(bones: Matrix4[], right: boolean, { palm, face, elbow }: Arm): void {
	const side = right ? 1 : -1;
	const [upper, fore, hand] = right
		? [JOINT.upperR, JOINT.foreR, JOINT.handR]
		: [JOINT.upperL, JOINT.foreL, JOINT.handL];
	const rest = v([PALM[0] * side, PALM[1], PALM[2]]);
	const shoulder = v(upper).applyMatrix4(bones[B.chest]!);
	const [r1, r2] = [v(fore).sub(v(upper)), rest.clone().sub(v(fore))];
	const [a, b] = [r1.length(), r2.length()];
	const way = v(palm).sub(shoulder);
	const far = Math.min(Math.max(way.length(), Math.abs(a - b) + 0.02), (a + b) * 0.998);
	way.normalize();
	const along = (a * a - b * b + far * far) / (2 * far);
	const off = Math.sqrt(Math.max(a * a - along * along, 0));
	const pole = v(elbow);
	pole.addScaledVector(way, -pole.dot(way)).normalize();
	const at = shoulder.clone().addScaledVector(way, along).addScaledVector(pole, off);
	const end = shoulder.clone().addScaledVector(way, far);
	const [u1, u2] = [at.clone().sub(shoulder), end.clone().sub(at)];
	const hinge = u1.clone().cross(u2).normalize();
	const [t1, t2] = [turnTo(r1, u1, hinge), turnTo(r2, u2, hinge)];
	// The forearm rolls until the palm faces where it should, the wrist takes the last part.
	const axis = u2.clone().normalize();
	const now = new Vector3(-side, 0, 0).transformDirection(t2);
	const want = v(face).addScaledVector(axis, -v(face).dot(axis)).normalize();
	now.addScaledVector(axis, -now.dot(axis)).normalize();
	const roll = Math.atan2(now.clone().cross(want).dot(axis), now.dot(want));
	const rolled = (share: number) => new Matrix4().makeRotationAxis(axis, roll * share).multiply(t2);
	bones[right ? B.upperR : B.upperL] = about(upper, t1, shoulder);
	bones[right ? B.foreR : B.foreL] = about(fore, rolled(0.55), at);
	const wrist = v(hand).applyMatrix4(about(fore, rolled(1), at));
	bones[right ? B.handR : B.handL] = about(hand, rolled(1), wrist);
}

/** The mug in a palm: its foot at the origin, upright along y, the handle along x. */
export function mugIn(palm: V3, handle: V3, tip: number): Matrix4 {
	const up = new Vector3(0, Math.cos(tip), Math.sin(tip));
	const x = v(handle).addScaledVector(up, -v(handle).dot(up)).normalize();
	const at = v(palm).addScaledVector(x, -HELD.off).addScaledVector(up, -HELD.up);
	return new Matrix4().makeBasis(x, up, x.clone().cross(up)).setPosition(at);
}
/** Where the lips are in a pose of the trunk. */
export const lipsOf = (pose: Pose): Vector3 => v(LIPS).applyMatrix4(solve(pose)[B.head]!);
/** The palm that brings a tipped mug's rim to the lips. */
export function palmAtLips(pose: Pose, handle: V3, tip = TIPPED): V3 {
	const mug = mugIn([0, 0, 0], handle, tip);
	// The lowest point of the rim: on the side of the face, a little inside.
	const rim = v([0, MUG.high - 0.004, 0]).applyMatrix4(mug);
	rim.add(new Vector3(0, -Math.sin(tip), Math.cos(tip)).multiplyScalar(MUG.r - 0.006));
	const p = lipsOf(pose).sub(rim);
	return [p.x, p.y, p.z];
}

/** Everything of a moment as the 17 bones; the last one is no bone but what the shader is told. */
export function settle({ pose, right, left, mug, say }: Moment): Matrix4[] {
	const bones = solve(pose);
	if (right) bend(bones, true, right);
	if (left) bend(bones, false, left);
	bones[B.prop] = mugIn(mug.palm, mug.handle, mug.tip);
	const lips = lipsOf(pose);
	// Rows of a matrix are what the table keeps: three times four numbers.
	bones[B.held] = new Matrix4().set(
		...([say.table, say.meet, say.mouth, say.lids] as const),
		...([lips.y, lips.z, say.drinks, say.sway] as const),
		...([...mug.palm, say.grip] as [number, number, number, number]),
		...([0, 0, 0, 1] as const)
	);
	return bones;
}
