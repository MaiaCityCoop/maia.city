// A pose of the body in plain numbers, and the matrices of all bones that follow from it. Hands and
// feet are given by where they are, never by angles: arms and legs bend until they reach. The left
// side is told as if it were a right one in a mirror, so everything is worked out only once.
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
	BODY,
	BONES,
	boneOf,
	halfOf,
	type Joint,
	JOINTS,
	PALM,
	PER_SIDE,
	right,
	THUMB,
	THUMB_JOINT,
	trunk,
	WRIST
} from './bones';
import type { V3 } from './hand/measure';

/** Radians per finger: aside (towards the thumb's side), and the bends of its three joints. */
export const BENDS = 4;
/** The thumb's four are: across the palm, away from it, and its two joints. */
export type Fingers = Float64Array;
export const newFingers = (): Fingers => new Float64Array(5 * BENDS);

export type Arm = {
	/** The wrist, in the body's frame: right, up, back. */
	at: Vector3;
	/** Turns the hand from how it hangs: palm to the thigh, thumb ahead. */
	turn: Quaternion;
	/** Where the elbow would like to go. */
	pole: Vector3;
	/** The shoulder's own reach: up and ahead, radians. */
	lift: number;
	reach: number;
	fingers: Fingers;
};
export type Leg = {
	/** The ankle, the foot's turn, where the knee points, and how far the toes bend up. */
	at: Vector3;
	turn: Quaternion;
	pole: Vector3;
	toes: number;
};
export type Figure = {
	/** Where the hips are, from the ground between the feet, and how the trunk turns there. */
	hips: Vector3;
	lean: Quaternion;
	/** Further turns of the back, the neck and the head, each on top of the one below. */
	back: Quaternion;
	neck: Quaternion;
	head: Quaternion;
	arms: readonly [Arm, Arm];
	legs: readonly [Leg, Leg];
};

const newArm = (): Arm => ({
	at: new Vector3(...WRIST),
	turn: new Quaternion(),
	pole: new Vector3(0.35, -0.2, 1),
	lift: 0,
	reach: 0,
	fingers: newFingers()
});
const newLeg = (): Leg => ({
	at: new Vector3(BODY.hip[0], BODY.ankle, 0),
	turn: new Quaternion(),
	pole: new Vector3(0.12, 0, -1),
	toes: 0
});
export const newFigure = (): Figure => ({
	hips: new Vector3(0, BODY.hips, 0),
	lean: new Quaternion(),
	back: new Quaternion(),
	neck: new Quaternion(),
	head: new Quaternion(),
	arms: [newArm(), newArm()],
	legs: [newLeg(), newLeg()]
});

const v3 = (p: V3) => new Vector3(...p);
const [TURN, SHIFT, WAY] = [new Matrix4(), new Matrix4(), new Quaternion()];

/** One bone after another: `m` turned by `q` about a place of the standing body. */
function after(m: Matrix4, about: Vector3, q: Quaternion, out: Matrix4): Matrix4 {
	TURN.makeRotationFromQuaternion(q);
	SHIFT.makeTranslation(-about.x, -about.y, -about.z);
	TURN.multiply(SHIFT);
	SHIFT.makeTranslation(about.x, about.y, about.z).multiply(TURN);
	return out.multiplyMatrices(m, SHIFT);
}
function bent(m: Matrix4, about: Vector3, axis: Vector3, angle: number, out: Matrix4): Matrix4 {
	return after(m, about, WAY.setFromAxisAngle(axis, angle), out);
}

type Turning = { at: Vector3; side: Vector3; up: Vector3 };
const turning = (j: Joint): Turning => ({ at: v3(j.at), side: v3(j.side), up: v3(j.up) });
const FINGER = JOINTS.map((list) => list.map(turning));
const ROOT = turning(THUMB_JOINT);
/** The thumb rolls about its own bone as it comes across the palm. */
const ROLL = new Vector3().crossVectors(ROOT.up, ROOT.side).normalize();

const HIPS = new Vector3(0, BODY.hips, 0);
const CHEST = new Vector3(0, BODY.chest, 0.01);
const NECK = new Vector3(0, BODY.neck, 0.015);
const SKULL = new Vector3(0, BODY.skull, 0.005);
const COLLAR = v3(BODY.collar);
const SHOULDER = v3(BODY.shoulder);
const ELBOW = new Vector3(SHOULDER.x, SHOULDER.y - BODY.upper, SHOULDER.z);
const HAND = v3(WRIST);
const HIP = v3(BODY.hip);
const KNEE = new Vector3(HIP.x, HIP.y - BODY.thigh, HIP.z);
const ANKLE = new Vector3(HIP.x, BODY.ankle, HIP.z);
const TOES = new Vector3(HIP.x + 0.01, 0.03, -BODY.ball);
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

const half = new Quaternion();
const whole = new Quaternion();
const NONE = new Quaternion();

/** Two bones that reach from `from` to `to`; the joint between them goes towards `pole`. */
const hinge = { x: new Vector3(), way: new Vector3(), side: new Vector3(), mid: new Vector3() };
function reach(from: Vector3, to: Vector3, pole: Vector3, a: number, b: number): number {
	const { way, side, mid } = hinge;
	way.subVectors(to, from);
	const far = Math.min(Math.max(way.length(), Math.abs(a - b) + 0.02), (a + b) * 0.9995);
	way.normalize();
	side.copy(pole).addScaledVector(way, -pole.dot(way));
	if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(way, -way.z);
	side.normalize();
	const along = (a * a + far * far - b * b) / (2 * far);
	const off = Math.sqrt(Math.max(a * a - along * along, 0));
	mid.copy(from).addScaledVector(way, along).addScaledVector(side, off);
	return far;
}

const [ax, ay, az] = [new Vector3(), new Vector3(), new Vector3()];
/** A bone that hung down from `rest` now starts at `from` and points to `to`; `x` is its hinge. */
function limb(rest: Vector3, from: Vector3, to: Vector3, x: Vector3, out: Matrix4): Matrix4 {
	ay.subVectors(from, to).normalize();
	ax.copy(x).addScaledVector(ay, -x.dot(ay)).normalize();
	az.crossVectors(ax, ay);
	out.makeBasis(ax, ay, az).setPosition(from);
	SHIFT.makeTranslation(-rest.x, -rest.y, -rest.z);
	return out.multiply(SHIFT);
}

const base = new Matrix4();
const [q0, q1, q2] = [new Quaternion(), new Quaternion(), new Quaternion()];
const [p0, p1, p2] = [new Vector3(), new Vector3(), new Vector3()];
const one = new Vector3(1, 1, 1);

/** The same matrix seen in a mirror that swaps left and right. */
function mirror(m: Matrix4, out: Matrix4): Matrix4 {
	out.copy(m);
	const e = out.elements;
	for (const i of FLIPS) e[i] = -e[i]!;
	return out;
}
const FLIPS = [1, 2, 4, 8, 12] as const;

export class Bones {
	/** One matrix each, from the standing body to where it is now, in the body's frame. */
	readonly list: readonly Matrix4[] = Array.from({ length: BONES }, () => new Matrix4());
	private readonly chest = [new Matrix4(), new Matrix4()] as const;
	private readonly hips = [new Matrix4(), new Matrix4()] as const;

	pose(f: Figure): void {
		this.trunk(f);
		for (const s of [0, 1] as const) {
			this.arm(f.arms[s], s);
			this.leg(f.legs[s], s);
		}
		// What was worked out in the mirror goes back to its own side.
		for (let b = trunk('head') + 1 + PER_SIDE; b < BONES; b++) mirror(this.list[b]!, this.list[b]!);
	}

	private trunk(f: Figure): void {
		const { list } = this;
		const at = (b: Parameters<typeof trunk>[0]) => list[trunk(b)]!;
		base.makeTranslation(f.hips.x - HIPS.x, f.hips.y - HIPS.y, f.hips.z - HIPS.z);
		after(base, HIPS, f.lean, at('hips'));
		half.slerpQuaternions(NONE, f.back, 0.5);
		after(at('hips'), CHEST, half, at('belly'));
		after(at('hips'), CHEST, f.back, at('chest'));
		after(at('chest'), NECK, f.neck, at('neck'));
		after(at('neck'), SKULL, f.head, at('head'));
		this.chest[0].copy(at('chest'));
		this.hips[0].copy(at('hips'));
		mirror(at('chest'), this.chest[1]);
		mirror(at('hips'), this.hips[1]);
	}

	private arm(arm: Arm, s: 0 | 1): void {
		const at = (b: Parameters<typeof right>[0]) => this.list[right(b) + s * PER_SIDE]!;
		q0.setFromAxisAngle(Z, arm.lift).multiply(q1.setFromAxisAngle(Y, arm.reach));
		after(this.chest[s], COLLAR, q0, at('collar'));
		p0.copy(SHOULDER).applyMatrix4(at('collar'));
		const far = reach(p0, arm.at, arm.pole, BODY.upper, BODY.fore);
		const { way, side, mid, x } = hinge;
		p1.copy(p0).addScaledVector(way, far);
		x.crossVectors(side, way);
		limb(SHOULDER, p0, mid, x, at('upper'));
		limb(ELBOW, mid, p1, x, at('fore'));
		this.between(at('upper'), at('fore'), ELBOW, at('elbow'));
		// The hand, and half of its turn for the forearm before it.
		q0.setFromRotationMatrix(at('fore'));
		q1.copy(q0).invert().multiply(arm.turn);
		const roll = 2 * Math.atan2(q1.y, q1.w);
		const near = Math.abs(roll) > Math.PI ? roll - Math.sign(roll) * Math.PI * 2 : roll;
		after(at('fore'), HAND, q2.setFromAxisAngle(Y, near * 0.55), at('twist'));
		const palm = this.list[PALM + s * PER_SIDE]!;
		palm.compose(p1, arm.turn, one);
		SHIFT.makeTranslation(-HAND.x, -HAND.y, -HAND.z);
		palm.multiply(SHIFT);
		this.fingers(arm.fingers, PALM + s * PER_SIDE);
	}

	/** Halfway between two bones, about the joint they share. */
	private between(a: Matrix4, b: Matrix4, joint: Vector3, out: Matrix4): void {
		q1.setFromRotationMatrix(a);
		q2.setFromRotationMatrix(b);
		p2.copy(joint).applyMatrix4(b);
		out.compose(p2, q1.slerp(q2, 0.5), one);
		SHIFT.makeTranslation(-joint.x, -joint.y, -joint.z);
		out.multiply(SHIFT);
	}

	private fingers(f: Fingers, palm: number): void {
		const { list } = this;
		const root = list[palm + THUMB]!;
		// Across the palm it also rolls, so its pad comes to face the other fingers' pads.
		q0.setFromAxisAngle(ROLL, f[0]! * 0.75);
		q0.multiply(q1.setFromAxisAngle(ROOT.side, -f[1]!));
		q0.multiply(q1.setFromAxisAngle(ROOT.up, -f[0]! * 0.55));
		after(list[palm]!, ROOT.at, q0, root);
		for (let i = 0; i < 5; i++) {
			const joints = FINGER[i]!;
			let before = i ? list[palm]! : root;
			for (let j = 0; j < joints.length; j++) {
				const { at, side, up } = joints[j]!;
				const bend = -f[i * BENDS + (i ? 1 + j : 2 + j)]!;
				const [mid, next] = [list[palm + halfOf(i, j)]!, list[palm + boneOf(i, j)]!];
				if (i && !j) {
					q0.setFromAxisAngle(up, f[i * BENDS]!);
					after(before, at, q1.copy(q0).multiply(q2.setFromAxisAngle(side, bend / 2)), mid);
					after(before, at, q0.multiply(q2.setFromAxisAngle(side, bend)), next);
				} else {
					bent(before, at, side, bend / 2, mid);
					bent(before, at, side, bend, next);
				}
				before = next;
			}
		}
	}

	private leg(leg: Leg, s: 0 | 1): void {
		const at = (b: Parameters<typeof right>[0]) => this.list[right(b) + s * PER_SIDE]!;
		p0.copy(HIP).applyMatrix4(this.hips[s]);
		const far = reach(p0, leg.at, leg.pole, BODY.thigh, BODY.shin);
		const { way, side, mid, x } = hinge;
		p1.copy(p0).addScaledVector(way, far);
		x.crossVectors(way, side);
		limb(HIP, p0, mid, x, at('thigh'));
		limb(KNEE, mid, p1, x, at('shin'));
		this.between(at('thigh'), at('shin'), KNEE, at('knee'));
		const foot = at('foot');
		foot.compose(p1, whole.copy(leg.turn), one);
		SHIFT.makeTranslation(-ANKLE.x, -ANKLE.y, -ANKLE.z);
		foot.multiply(SHIFT);
		bent(foot, TOES, X, leg.toes, at('toes'));
	}
}
