// The skeleton of everybody at the wave, and how a pose becomes bones. A pose is a row of numbers:
// where hips, wrists and ankles are and how the back bends; elbows and knees follow from the length
// of the bones. Rows can be mixed number by number, so a jump is a mix of standing and riding.
//
// A body stands upright at the origin, looks north (-z), its right hand to the east (+x).
export const BONES = [
	...['pelvis', 'belly', 'chest', 'neck', 'head', 'upperL', 'foreL', 'handL', 'upperR'],
	...['foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'thing']
] as const;
export const COUNT = 18;
export const B = {
	...{ pelvis: 0, belly: 1, chest: 2, neck: 3, head: 4, upperL: 5, foreL: 6, handL: 7 },
	...{ upperR: 8, foreR: 9, handR: 10, thighL: 11, shinL: 12, footL: 13, thighR: 14 },
	...{ shinR: 15, footR: 16, thing: 17 }
} as const;
export type V3 = readonly [number, number, number];

/** Joints of a body of 1.78 m, standing. */
export const JOINT: readonly V3[] = [
	...([
		[0, 0.96, 0.005],
		[0, 1.09, 0],
		[0, 1.25, 0.012],
		[0, 1.5, 0.018],
		[0, 1.605, 0.004]
	] as const),
	...([
		[-0.18, 1.435, 0.012],
		[-0.19, 1.145, 0.016],
		[-0.195, 0.89, 0]
	] as const),
	...([
		[0.18, 1.435, 0.012],
		[0.19, 1.145, 0.016],
		[0.195, 0.89, 0]
	] as const),
	...([
		[-0.088, 0.925, 0],
		[-0.092, 0.5, 0],
		[-0.092, 0.085, 0.012]
	] as const),
	...([
		[0.088, 0.925, 0],
		[0.092, 0.5, 0],
		[0.092, 0.085, 0.012]
	] as const),
	[0, 0, 0]
];

/** Hands: wrist, how far the elbow stands out, the wrist's bend and turn. Feet: ankle, way, tilt,
 * how far the knee stands out. */
export type Limb = readonly [number, number, number, number?, number?, number?];
export type PoseOf = {
	/** The hips' middle; which way they face (0 north, clockwise), lean forward and to the right. */
	at?: V3;
	hips?: V3;
	/** The back from hips to shoulders: forward, to the right, turned to the right. */
	back?: V3;
	/** The head: turned to the right, nodding down, tipped to the right. */
	head?: V3;
	left?: Limb;
	right?: Limb;
	footL?: Limb;
	footR?: Limb;
	/** The board, the phone: its middle, and which way it looks, leans forward, rolls right. */
	thing?: Limb;
};
/** Where a row of a pose keeps what. */
export const P = {
	at: 0,
	hips: 3,
	back: 6,
	head: 9,
	hand: [12, 18],
	foot: [24, 30],
	thing: 36
} as const;
export const POSE = 42;
export type Pose = Float64Array;

const STANDING: Required<PoseOf> = {
	...{ at: [0, 0.96, 0.005], hips: [0, 0, 0], back: [0, 0, 0], head: [0, 0, 0] },
	left: [-0.21, 0.9, -0.03, 0.2, 0, 0],
	right: [0.21, 0.9, -0.03, 0.2, 0, 0],
	footL: [-0.1, 0.085, 0.012, -0.12, 0, 0.1],
	footR: [0.1, 0.085, 0.012, 0.12, 0, 0.1],
	thing: [0, 0, 0, 0, 0, 0]
};
/** Fills a row from what is different from plain standing. */
export function poseOf(p: PoseOf): Pose {
	const q = { ...STANDING, ...p };
	const out = new Float64Array(POSE);
	const put = (at: number, list: readonly (number | undefined)[]) =>
		list.forEach((v, i) => {
			out[at + i] = v ?? 0;
		});
	put(P.at, q.at);
	put(P.hips, q.hips);
	put(P.back, q.back);
	put(P.head, q.head);
	put(P.hand[0], q.left);
	put(P.hand[1], q.right);
	put(P.foot[0], q.footL);
	put(P.foot[1], q.footR);
	put(P.thing, q.thing);
	return out;
}
export function mixPose(a: Pose, b: Pose, t: number, out: Pose): Pose {
	for (let i = 0; i < POSE; i++) out[i] = a[i]! + (b[i]! - a[i]!) * t;
	return out;
}

/** A bone's place now: three axes in columns, then its joint. */
export const FLOATS = 12;
export type Bones = Float64Array;
export const newBones = (): Bones => new Float64Array(COUNT * FLOATS);

type M = Float64Array;
const mat = () => new Float64Array(FLOATS);
const [spun, root, joint, aim, pole] = [mat(), mat(), mat(), mat(), mat()];

/** Turned to its right, leaning forward and to its right, in this order. */
export function turnOf(out: M, yaw: number, lean: number, roll: number, o = 0): M {
	const [cy, sy] = [Math.cos(yaw), -Math.sin(yaw)];
	const [cx, sx] = [Math.cos(lean), -Math.sin(lean)];
	const [cz, sz] = [Math.cos(roll), -Math.sin(roll)];
	out[o] = cy * cz + sy * sx * sz;
	out[o + 1] = cx * sz;
	out[o + 2] = -sy * cz + cy * sx * sz;
	out[o + 3] = -cy * sz + sy * sx * cz;
	out[o + 4] = cx * cz;
	out[o + 5] = sy * sz + cy * sx * cz;
	out[o + 6] = sy * cx;
	out[o + 7] = -sx;
	out[o + 8] = cy * cx;
	return out;
}

/** out's axes = a's axes * b's axes. */
function chain(out: M, o: number, a: M, ao: number, b: M): void {
	for (let c = 0; c < 9; c += 3)
		for (let r = 0; r < 3; r++)
			out[o + c + r] = a[ao + r]! * b[c]! + a[ao + 3 + r]! * b[c + 1]! + a[ao + 6 + r]! * b[c + 2]!;
}
/** Where a point of the standing body is, carried by one bone. */
export function carry(bones: Bones, bone: number, p: V3 | M, out: M | number[]): void {
	const o = bone * FLOATS;
	const j = JOINT[bone]!;
	const [x, y, z] = [p[0]! - j[0], p[1]! - j[1], p[2]! - j[2]];
	for (let r = 0; r < 3; r++)
		out[r] = bones[o + 9 + r]! + bones[o + r]! * x + bones[o + 3 + r]! * y + bones[o + 6 + r]! * z;
}
/** The other way: a point now, back in the standing body. */
export function uncarry(bones: Bones, bone: number, p: ArrayLike<number>, out: number[]): void {
	const o = bone * FLOATS;
	const j = JOINT[bone]!;
	const [x, y, z] = [p[0]! - bones[o + 9]!, p[1]! - bones[o + 10]!, p[2]! - bones[o + 11]!];
	for (let c = 0; c < 3; c++)
		out[c] = j[c]! + bones[o + c * 3]! * x + bones[o + c * 3 + 1]! * y + bones[o + c * 3 + 2]! * z;
}

/** Hangs a bone on its parent, turned by its own yaw, lean and roll. */
function link(bones: Bones, bone: number, parent: number, y: number, x: number, z: number) {
	turnOf(spun, y, x, z);
	const o = bone * FLOATS;
	chain(bones, o, bones, parent * FLOATS, spun);
	carry(bones, parent, JOINT[bone]!, joint);
	for (let r = 0; r < 3; r++) bones[o + 9 + r] = joint[r]!;
}

const lengths = (a: number, b: number) =>
	Math.hypot(JOINT[a]![0] - JOINT[b]![0], JOINT[a]![1] - JOINT[b]![1], JOINT[a]![2] - JOINT[b]![2]);
const LONG = {
	arm: [lengths(B.upperL, B.foreL), lengths(B.foreL, B.handL)],
	leg: [lengths(B.thighL, B.shinL), lengths(B.shinL, B.footL)]
} as const;

/** Two bones from `root` to `aim`, the middle joint towards `pole`; `back` 1 where the pole is the
 * back of the bones (an elbow), -1 where it is their front (a knee). */
function reach(bones: Bones, upper: number, long: readonly number[], back: 1 | -1): void {
	const [a, b] = [long[0]!, long[1]!];
	let [tx, ty, tz] = [aim[0]! - root[0]!, aim[1]! - root[1]!, aim[2]! - root[2]!];
	const d0 = Math.hypot(tx, ty, tz) || 1e-6;
	const d = Math.min(Math.max(d0, Math.abs(a - b) + 0.03), (a + b) * 0.9985);
	[tx, ty, tz] = [tx / d0, ty / d0, tz / d0];
	const along = (a * a + d * d - b * b) / (2 * d);
	const out = Math.sqrt(Math.max(a * a - along * along, 0));
	const k = pole[0]! * tx + pole[1]! * ty + pole[2]! * tz;
	let [px, py, pz] = [pole[0]! - k * tx, pole[1]! - k * ty, pole[2]! - k * tz];
	const l = Math.hypot(px, py, pz) || 1;
	[px, py, pz] = [px / l, py / l, pz / l];
	const [ex, ey, ez] = [
		...[root[0]! + tx * along + px * out, root[1]! + ty * along + py * out],
		root[2]! + tz * along + pz * out
	] as [number, number, number];
	const [wx, wy, wz] = [root[0]! + tx * d, root[1]! + ty * d, root[2]! + tz * d];
	const o = upper * FLOATS;
	limb(bones, o, root[0]!, root[1]!, root[2]!, ex, ey, ez, px * back, py * back, pz * back);
	limb(bones, o + FLOATS, ex, ey, ez, wx, wy, wz, px * back, py * back, pz * back);
	bones[o + 2 * FLOATS + 9] = wx;
	bones[o + 2 * FLOATS + 10] = wy;
	bones[o + 2 * FLOATS + 11] = wz;
}
/** One bone from a to b whose back looks towards z. */
function limb(
	bones: Bones,
	o: number,
	...[ax, ay, az, bx, by, bz, zx, zy, zz]: [
		...[number, number, number, number, number, number, number, number, number]
	]
): void {
	const l = Math.hypot(ax - bx, ay - by, az - bz) || 1;
	const [ux, uy, uz] = [(ax - bx) / l, (ay - by) / l, (az - bz) / l];
	const k = zx * ux + zy * uy + zz * uz;
	const [vx, vy, vz] = [zx - k * ux, zy - k * uy, zz - k * uz];
	const n = Math.hypot(vx, vy, vz) || 1;
	const [wx, wy, wz] = [vx / n, vy / n, vz / n];
	bones[o] = uy * wz - uz * wy;
	bones[o + 1] = uz * wx - ux * wz;
	bones[o + 2] = ux * wy - uy * wx;
	bones[o + 3] = ux;
	bones[o + 4] = uy;
	bones[o + 5] = uz;
	bones[o + 6] = wx;
	bones[o + 7] = wy;
	bones[o + 8] = wz;
	bones[o + 9] = ax;
	bones[o + 10] = ay;
	bones[o + 11] = az;
}

const soft = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

function arm(bones: Bones, p: Pose, i: 0 | 1): void {
	const upper = i ? B.upperR : B.upperL;
	const side = i ? 1 : -1;
	const h = P.hand[i];
	aim[0] = p[h]!;
	aim[1] = p[h + 1]!;
	aim[2] = p[h + 2]!;
	const c = B.chest * FLOATS;
	// The shoulder goes along: up with a raised hand, forward with a reaching one.
	carry(bones, B.chest, JOINT[upper]!, root);
	const [x, y, z] = [aim[0]! - root[0]!, aim[1]! - root[1]!, aim[2]! - root[2]!];
	const up = x * bones[c + 3]! + y * bones[c + 4]! + z * bones[c + 5]!;
	const fore = -(x * bones[c + 6]! + y * bones[c + 7]! + z * bones[c + 8]!);
	const lift = 0.065 * soft(-0.15, 0.4, up);
	const push = 0.045 * soft(0.1, 0.45, fore) - 0.03 * soft(0, 0.3, -fore);
	for (let r = 0; r < 3; r++)
		root[r]! += bones[c + 3 + r]! * lift - bones[c + 6 + r]! * push - bones[c + r]! * side * lift;
	const e = p[h + 3]!;
	const [ce, se] = [Math.cos(e), Math.sin(e) * side];
	for (let r = 0; r < 3; r++)
		pole[r] = bones[c + r]! * se - bones[c + 3 + r]! * ce * 0.6 + bones[c + 6 + r]! * ce * 0.8;
	reach(bones, upper, LONG.arm, 1);
	// Turned about the forearm first, then bent towards the palm; back over the hand below zero.
	turnOf(spun, p[h + 5]! * -side, 0, p[h + 4]! * side);
	chain(bones, (upper + 2) * FLOATS, bones, (upper + 1) * FLOATS, spun);
}

function leg(bones: Bones, p: Pose, i: 0 | 1): void {
	const thigh = i ? B.thighR : B.thighL;
	const f = P.foot[i];
	carry(bones, B.pelvis, JOINT[thigh]!, root);
	aim[0] = p[f]!;
	aim[1] = p[f + 1]!;
	aim[2] = p[f + 2]!;
	const way = p[f + 3]! + (i ? 1 : -1) * p[f + 5]!;
	pole[0] = Math.sin(way);
	pole[1] = 0.35;
	pole[2] = -Math.cos(way);
	reach(bones, thigh, LONG.leg, -1);
	turnOf(bones, p[f + 3]!, -p[f + 4]!, 0, (thigh + 2) * FLOATS);
}

/** All bones of a pose, in the frame of whoever stands there. */
export function solve(p: Pose, bones: Bones): Bones {
	turnOf(bones, p[P.hips]!, p[P.hips + 1]!, p[P.hips + 2]!, 0);
	for (let r = 0; r < 3; r++) bones[9 + r] = p[P.at + r]!;
	const [bend, side, twist] = [p[P.back]!, p[P.back + 1]!, p[P.back + 2]!];
	link(bones, B.belly, B.pelvis, twist * 0.4, bend * 0.5, side * 0.5);
	link(bones, B.chest, B.belly, twist * 0.6, bend * 0.5, side * 0.5);
	const [turn, nod, tip] = [p[P.head]!, p[P.head + 1]!, p[P.head + 2]!];
	link(bones, B.neck, B.chest, turn * 0.4, nod * 0.45, tip * 0.5);
	link(bones, B.head, B.neck, turn * 0.6, nod * 0.55, tip * 0.5);
	arm(bones, p, 0);
	arm(bones, p, 1);
	leg(bones, p, 0);
	leg(bones, p, 1);
	const o = B.thing * FLOATS;
	turnOf(bones, p[P.thing + 3]!, p[P.thing + 4]!, p[P.thing + 5]!, o);
	for (let r = 0; r < 3; r++) bones[o + 9 + r] = p[P.thing + r]!;
	return bones;
}
