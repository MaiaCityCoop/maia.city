// The bones of one body, worked out anew in every picture: a pose says where the pelvis is, how the
// trunk leans and where feet and hands are; knees and elbows follow. No memory is taken while it
// runs, so sixty bodies cost less than a millisecond.
//
// The body's own frame: metres of somebody 1.76 m tall, face to -z, right hand to +x, y up from the
// grass under the pelvis. The bones, joints and models are the city's people's (people/motion).
import { B, BONES, JOINT } from '../../../people/motion/bones';

export type V3 = readonly [number, number, number];
export type P3 = [number, number, number];
/** Three rows of four numbers a bone: a turn and a move. */
const SIZE = 12;
export const BONE_COUNT = BONES.length;

export class Limb {
	/** Where the ankle or the wrist is; the turn of foot or hand; which way knee or elbow points. */
	readonly at: P3 = [0, 0, 0];
	/** Of a foot: toes up (+) or down, and turned to the left. */
	pitch = 0;
	yaw = 0;
	readonly pole: P3 = [0, 0, -1];
	/** Of an arm: 1 when the hand is at `at`, 0 when it swings by `swing`, `out` and `bend`. */
	held = 0;
	swing = 0;
	out = 0;
	turn = 0;
	bend = 0.3;
}

export class Pose {
	/** The pelvis: place of its joint, and its turn: lean back (+), turned left, leaning left. */
	readonly hips: P3 = [0, 0.95, 0];
	readonly lean: P3 = [0, 0, 0];
	readonly chest: P3 = [0, 0, 0];
	readonly head: P3 = [0, 0, 0];
	/** Tips the whole body over: the way its spine points, for whoever dives, slides or lies. */
	readonly spine: P3 = [0, 1, 0];
	readonly footL = new Limb();
	readonly footR = new Limb();
	readonly armL = new Limb();
	readonly armR = new Limb();
}

/** Turns about y, then x, then z, as people/motion does. */
function euler(out: Float64Array, o: number, x: number, y: number, z: number): void {
	const [a, b] = [Math.cos(x), Math.sin(x)];
	const [c, d] = [Math.cos(y), Math.sin(y)];
	const [e, f] = [Math.cos(z), Math.sin(z)];
	out[o] = c * e + d * b * f;
	out[o + 1] = d * b * e - c * f;
	out[o + 2] = a * d;
	out[o + 4] = a * f;
	out[o + 5] = a * e;
	out[o + 6] = -b;
	out[o + 8] = c * b * f - d * e;
	out[o + 9] = d * f + c * b * e;
	out[o + 10] = a * c;
}
const own = new Float64Array(SIZE);

export class Rig {
	readonly m = new Float64Array(BONE_COUNT * SIZE);
	private readonly p: P3 = [0, 0, 0];

	/** Where a point of the standing body is now. */
	point(bone: number, [x, y, z]: V3, out: P3 = this.p): P3 {
		const { m } = this;
		const o = bone * SIZE;
		out[0] = m[o]! * x + m[o + 1]! * y + m[o + 2]! * z + m[o + 3]!;
		out[1] = m[o + 4]! * x + m[o + 5]! * y + m[o + 6]! * z + m[o + 7]!;
		out[2] = m[o + 8]! * x + m[o + 9]! * y + m[o + 10]! * z + m[o + 11]!;
		return out;
	}

	/** Puts the joint of a bone at a place, its turn being set. */
	private pin(bone: number, [jx, jy, jz]: V3, x: number, y: number, z: number): void {
		const { m } = this;
		const o = bone * SIZE;
		m[o + 3] = x - (m[o]! * jx + m[o + 1]! * jy + m[o + 2]! * jz);
		m[o + 7] = y - (m[o + 4]! * jx + m[o + 5]! * jy + m[o + 6]! * jz);
		m[o + 11] = z - (m[o + 8]! * jx + m[o + 9]! * jy + m[o + 10]! * jz);
	}

	/** A bone that hangs on another one, turned by its own angles. */
	private hang(bone: number, on: number, joint: V3, x: number, y: number, z: number): void {
		const { m } = this;
		const [at0, at1, at2] = this.point(on, joint);
		euler(own, 0, x, y, z);
		const [o, q] = [bone * SIZE, on * SIZE];
		for (let r = 0; r < 12; r += 4)
			for (let c = 0; c < 3; c++)
				m[o + r + c] =
					m[q + r]! * own[c]! + m[q + r + 1]! * own[4 + c]! + m[q + r + 2]! * own[8 + c]!;
		this.pin(bone, joint, at0, at1, at2);
	}

	/** A bone that points from one place to another, its front turned towards `f`. */
	private span(bone: number, joint: V3, a: P3, k: P3, f: P3): void {
		const { m } = this;
		let [ux, uy, uz] = [a[0] - k[0], a[1] - k[1], a[2] - k[2]];
		const size = Math.hypot(ux, uy, uz) || 1;
		ux /= size;
		uy /= size;
		uz /= size;
		const d = f[0] * ux + f[1] * uy + f[2] * uz;
		let [zx, zy, zz] = [d * ux - f[0], d * uy - f[1], d * uz - f[2]];
		const far = Math.hypot(zx, zy, zz) || 1;
		zx /= far;
		zy /= far;
		zz /= far;
		const o = bone * SIZE;
		m[o] = uy * zz - uz * zy;
		m[o + 4] = uz * zx - ux * zz;
		m[o + 8] = ux * zy - uy * zx;
		m[o + 1] = ux;
		m[o + 5] = uy;
		m[o + 9] = uz;
		m[o + 2] = zx;
		m[o + 6] = zy;
		m[o + 10] = zz;
		this.pin(bone, joint, a[0], a[1], a[2]);
	}

	private readonly a: P3 = [0, 0, 0];
	private readonly k: P3 = [0, 0, 0];
	private readonly t: P3 = [0, 0, 0];
	private readonly f: P3 = [0, 0, 0];
	private readonly way = new Limb();

	/** Two bones to a place: hip, knee, ankle or shoulder, elbow, wrist. What is too far is not reached. */
	private reach(upper: number, on: number, joints: readonly [V3, V3], long: V3, limb: Limb): void {
		const { a, k, t, f } = this;
		this.point(on, joints[0], a);
		const [l1, l2] = [long[0], long[1]];
		let [dx, dy, dz] = [limb.at[0] - a[0], limb.at[1] - a[1], limb.at[2] - a[2]];
		const far = Math.hypot(dx, dy, dz) || 1;
		dx /= far;
		dy /= far;
		dz /= far;
		const d = Math.min(Math.max(far, 0.16), (l1 + l2) * 0.9985);
		const [px, py, pz] = limb.pole;
		const along = px * dx + py * dy + pz * dz;
		let [qx, qy, qz] = [px - along * dx, py - along * dy, pz - along * dz];
		const size = Math.hypot(qx, qy, qz) || 1;
		qx /= size;
		qy /= size;
		qz /= size;
		const x = (l1 * l1 + d * d - l2 * l2) / (2 * d);
		const h = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
		k[0] = a[0] + dx * x + qx * h;
		k[1] = a[1] + dy * x + qy * h;
		k[2] = a[2] + dz * x + qz * h;
		t[0] = a[0] + dx * d;
		t[1] = a[1] + dy * d;
		t[2] = a[2] + dz * d;
		// Knees point the way the pole does, elbows away from it.
		const front = long[2];
		f[0] = qx * front + dx * 0.02;
		f[1] = qy * front + dy * 0.02;
		f[2] = qz * front + dz * 0.02;
		this.span(upper, joints[0], a, k, f);
		this.span(upper + 1, joints[1], k, t, f);
	}

	private leg(right: boolean, limb: Limb): void {
		const thigh = right ? B.thighR : B.thighL;
		const joints = right
			? ([JOINT.thighR, JOINT.shinR] as const)
			: ([JOINT.thighL, JOINT.shinL] as const);
		this.reach(thigh, B.hips, joints, LEG, limb);
		const foot = thigh + 2;
		euler(this.m, foot * SIZE, limb.pitch, limb.yaw, 0);
		this.pin(foot, right ? JOINT.footR : JOINT.footL, this.t[0], this.t[1], this.t[2]);
	}

	private arm(right: boolean, limb: Limb): void {
		const upper = right ? B.upperR : B.upperL;
		const [j0, j1, j2] = right
			? [JOINT.upperR, JOINT.foreR, JOINT.handR]
			: [JOINT.upperL, JOINT.foreL, JOINT.handL];
		const side = right ? 1 : -1;
		if (limb.held < 0.999) {
			this.hang(upper, B.chest, j0, limb.swing, side * -limb.turn, side * limb.out);
			this.hang(upper + 1, upper, j1, limb.bend, side * 0.25, side * -0.06);
			this.hang(upper + 2, upper + 1, j2, 0.12, 0, 0);
			if (limb.held < 0.001) return;
		}
		// On the way from swinging to holding: hand and elbow are between the two.
		const { way } = this;
		const [hand, elbow, root] = [
			[0, 0, 0],
			[0, 0, 0],
			[0, 0, 0]
		] as [P3, P3, P3];
		this.point(upper + 2, j2, hand);
		this.point(upper + 1, j1, elbow);
		this.point(B.chest, j0, root);
		const free = limb.held < 0.999 ? 1 - limb.held : 0;
		for (let i = 0; i < 3; i++) {
			way.at[i] = limb.at[i]! + (hand[i]! - limb.at[i]!) * free;
			const out = (elbow[i]! - (root[i]! + hand[i]!) / 2) * 6;
			way.pole[i] = limb.pole[i]! + (out - limb.pole[i]!) * free;
		}
		this.reach(upper, B.chest, [j0, j1], ARM, way);
		this.hang(upper + 2, upper + 1, j2, 0.15, 0, 0);
	}

	/** Tips a turned pelvis over, the shortest way from upright to `spine`. */
	private tip([x, y, z]: V3): void {
		if (y > 0.9999) return;
		const size = Math.hypot(x, y, z) || 1;
		const [ax, ay, az] = [x / size, y / size, z / size];
		// Around the axis (az, 0, -ax), by the angle whose cosine is ay.
		const k = 1 / (1 + Math.max(ay, -0.95));
		const r = [
			...[1 - ax * ax * k, ax, -ax * az * k],
			...[-ax, ay, -az],
			...[-ax * az * k, az, 1 - az * az * k]
		];
		const { m } = this;
		const o = B.hips * SIZE;
		own.set(m.subarray(o, o + 12));
		for (let i = 0; i < 3; i++)
			for (let c = 0; c < 3; c++)
				m[o + i * 4 + c] =
					r[i * 3]! * own[c]! + r[i * 3 + 1]! * own[4 + c]! + r[i * 3 + 2]! * own[8 + c]!;
	}

	solve(p: Pose): void {
		euler(this.m, B.hips * SIZE, p.lean[0], p.lean[1], p.lean[2]);
		this.tip(p.spine);
		this.pin(B.hips, JOINT.hips, p.hips[0], p.hips[1], p.hips[2]);
		this.hang(B.chest, B.hips, JOINT.chest, p.chest[0], p.chest[1], p.chest[2]);
		this.hang(B.head, B.chest, JOINT.head, p.head[0], p.head[1], p.head[2]);
		this.leg(false, p.footL);
		this.leg(true, p.footR);
		this.arm(false, p.armL);
		this.arm(true, p.armR);
	}

	/** Something held upright in the right hand, its grip modelled where a hanging hand is. */
	hold(lift: number): void {
		const [x, y, z] = JOINT.handR;
		this.point(B.handR, [x, y - 0.07, z], this.t);
		const o = B.held * SIZE;
		this.m.set([1, 0, 0, this.t[0] - x, 0, 1, 0, this.t[1] - y + lift, 0, 0, 1, this.t[2] - z], o);
	}

	/** The matrices as the shader reads them: three texels a bone. */
	write(out: Float32Array, at: number): void {
		out.set(this.m, at);
	}
}
/** Upper bone, lower bone, and whether the joint between them bends to the front or the back. */
const LEG: V3 = [JOINT.thighL[1] - JOINT.shinL[1], JOINT.shinL[1] - JOINT.footL[1], 1];
const ARM: V3 = [JOINT.upperL[1] - JOINT.foreL[1], JOINT.foreL[1] - JOINT.handL[1], -1];
/** Longest way from hip to ankle. */
export const LEG_LONG = LEG[0] + LEG[1];
