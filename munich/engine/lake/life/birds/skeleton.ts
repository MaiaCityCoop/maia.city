// The bones every bird shares, from a sparrow to a swan. A bird is modelled at rest with its neck
// stretched out ahead, wings spread flat, legs hanging; a pose says where the head is, how the neck
// leaves the breast, where the feet stand, and this file finds the bones in between. The neck is a
// curve of constant length, because a goose has more joints in it than anyone would want to turn.
//
// A bird looks along -z, its right wing is +x, and y = 0 is the middle of its trunk. Matrices are
// three rows of four numbers, as the graphics card reads them. Nothing here allocates per frame.
import type { Frameset } from './kinds';
import { bar, type M, mul, setFrame, setTurn, unit } from './matrix';

export const NECK = 6;
export const BONE = {
	body: 0,
	/** Six frames along the neck; the first turns only half as far, so the breast bends softly. */
	neck: 1,
	head: 7,
	jaw: 8,
	tail: 9,
	/** Feathers of the folded wing; they vanish while it is open. */
	folded: 10,
	armR: 11,
	foreR: 12,
	handR: 13,
	armL: 14,
	foreL: 15,
	handL: 16,
	thighR: 17,
	shankR: 18,
	footR: 19,
	thighL: 20,
	shankL: 21,
	footL: 22
} as const;
export const BONES = 23;
/** Numbers a bird takes on the graphics card: three rows of four for a bone, one more for lids and age. */
export const POSED = BONES * 12 + 4;

/** What a pose is made of, as places in one list of numbers, so two poses blend in one loop. */
export const P = {
	/** Metres of the trunk's middle over the ground or the water. */
	lift: 0,
	pitch: 1,
	roll: 2,
	yaw: 3,
	/** The head's joint from the neck's root, in lengths of the neck: ahead, up, to the right. */
	ahead: 4,
	up: 5,
	side: 6,
	/** The angle the neck leaves the breast at and the one it meets the skull at, over level. */
	root: 7,
	nape: 8,
	/** The same two, to the right. */
	rootSide: 9,
	napeSide: 10,
	/** Of the head itself, against level ground and the bird's own heading. */
	nod: 11,
	look: 12,
	tilt: 13,
	gape: 14,
	tailUp: 15,
	tailSide: 16,
	fan: 17,
	/** 0 folded, 1 spread; how far the arm is raised, how much the hand hangs behind, the twist. */
	open: 18,
	raise: 19,
	droop: 20,
	sweep: 21,
	twist: 22,
	/** Feet, right then left: right of the middle, ahead of it, over the ground, pitch, spread. */
	footR: 23,
	footL: 28,
	/** Feathers let out or drawn in: 1 is at ease. */
	puff: 33,
	/** Lids: 0 open, 1 shut. */
	lid: 34,
	/** Metres the trunk is pushed to the right and ahead. */
	right: 35,
	push: 36
} as const;
export const PARTS = 37;
export type Pose = Float32Array;
export const newPose = (): Pose => {
	const p = new Float32Array(PARTS);
	p[P.puff] = 1;
	return p;
};

/** How far the head is from the neck's root, in lengths of the neck. */
const reachOf = (p: Pose) => Math.hypot(p[P.ahead]!, p[P.up]!, p[P.side]!);

export function mixPose(out: Pose, a: Pose, b: Pose, t: number): Pose {
	const want = reachOf(a) + (reachOf(b) - reachOf(a)) * t;
	const round = a[P.ahead]! > 0 && b[P.ahead]! > 0;
	for (let i = 0; i < PARTS; i++) out[i] = a[i]! + (b[i]! - a[i]!) * t;
	// A head that goes from up to down swings round in front; it does not sink into the breast.
	const left = want * want - out[P.up]! ** 2 - out[P.side]! ** 2;
	if (round && left > 0) out[P.ahead] = Math.max(out[P.ahead]!, Math.sqrt(left));
	return out;
}

const world = new Float64Array(12);
const body = new Float64Array(12);
const own = new Float64Array(12);
const back = new Float64Array(12);
const frame = new Float64Array(12);
const root = new Float64Array(3);
const goal = new Float64Array(3);
const t0 = new Float64Array(3);
const t1 = new Float64Array(3);
const s0 = new Float64Array(3);
const s1 = new Float64Array(3);
const at = new Float64Array(3);
const way = new Float64Array(3);
const side = new Float64Array(3);

const direction = (out: M, rise: number, right: number) => {
	out[0] = Math.cos(rise) * Math.sin(right);
	out[1] = Math.sin(rise);
	out[2] = -Math.cos(rise) * Math.cos(right);
};

/** The right-hand side of whoever is turned this far to the right. */
const level = (out: M, turned: number) => {
	out[0] = Math.cos(turned);
	out[1] = 0;
	out[2] = Math.sin(turned);
};

/** A point of the curve from root to goal whose ends leave along t0 and t1, both `pull` strong. */
function curve(t: number, pull: number): void {
	const u = 1 - t;
	const a = u * u * (1 + 2 * t);
	const b = t * t * (3 - 2 * t);
	const c = t * u * u * pull;
	const d = -t * t * u * pull;
	for (let i = 0; i < 3; i++) at[i] = root[i]! * a + goal[i]! * b + t0[i]! * c + t1[i]! * d;
}

function lengthOf(pull: number): number {
	let long = 0;
	let x = root[0]!;
	let y = root[1]!;
	let z = root[2]!;
	for (let i = 1; i <= 10; i++) {
		curve(i / 10, pull);
		long += Math.hypot(at[0]! - x, at[1]! - y, at[2]! - z);
		x = at[0]!;
		y = at[1]!;
		z = at[2]!;
	}
	return long;
}

/** The pull with which the neck keeps its length, however near the head comes. */
function pullFor(long: number, loose: number): number {
	const straight = Math.hypot(goal[0]! - root[0]!, goal[1]! - root[1]!, goal[2]! - root[2]!);
	if (straight >= long * 0.995) {
		const k = (long * 0.995) / straight;
		for (let i = 0; i < 3; i++) goal[i] = root[i]! + (goal[i]! - root[i]!) * k;
	}
	// Never so strong that the curve runs past its own ends and folds.
	let low = straight * 0.3;
	let high = Math.max(straight * (1.5 + 3 * loose), long * 0.5);
	for (let i = 0; i < 12; i++) {
		const mid = (low + high) / 2;
		if (lengthOf(mid) < long) low = mid;
		else high = mid;
	}
	return (low + high) / 2;
}

/** Where on the curve the neck's frames sit; the first is the breast's own. */
export const ALONG = [0, 0.1, 0.325, 0.55, 0.775, 1] as const;

function neck(set: Frameset, pose: Pose, out: Float32Array, o: number): void {
	const { root: r, long, lean, slack } = set.neck;
	for (let i = 0; i < 3; i++)
		root[i] = body[i * 4 + 1]! * r[1] - body[i * 4 + 2]! * r[0] + body[i * 4 + 3]!;
	goal[0] = root[0]! + pose[P.side]! * long;
	goal[1] = root[1]! + pose[P.up]! * long;
	goal[2] = root[2]! - pose[P.ahead]! * long;
	direction(t0, pose[P.root]!, pose[P.rootSide]!);
	direction(t1, pose[P.nape]!, pose[P.napeSide]!);
	level(s0, pose[P.rootSide]!);
	level(s1, pose[P.napeSide]! * 0.4 + pose[P.look]! * 0.6);
	// Feathers hide most of a neck's bends, so a goose that draws its head in only looks shorter;
	// what `slack` leaves over is the curve one sees, a swan's most of all.
	const reach = Math.hypot(goal[0]! - root[0]!, goal[1]! - root[1]!, goal[2]! - root[2]!);
	const seen = Math.min(Math.max(reach * slack, long * 0.62), long);
	const pull = pullFor(seen, slack - 1);
	const thick = 0.35 + 0.65 * pose[P.puff]!;
	for (let k = 0; k < NECK; k++) {
		const t = ALONG[k]!;
		curve(t, pull);
		if (k === 0) {
			// Half way between where the trunk points and where the neck goes.
			direction(way, (pose[P.root]! + pose[P.pitch]! + lean) / 2, pose[P.rootSide]! / 2);
			level(side, pose[P.rootSide]! / 2);
		} else {
			const e = 0.02;
			const ax = at[0]!;
			const ay = at[1]!;
			const az = at[2]!;
			curve(t > 0.5 ? t - e : t + e, pull);
			const f = t > 0.5 ? -1 : 1;
			way[0] = (at[0]! - ax) * f;
			way[1] = (at[1]! - ay) * f;
			way[2] = (at[2]! - az) * f;
			at[0] = ax;
			at[1] = ay;
			at[2] = az;
			unit(way);
			for (let i = 0; i < 3; i++) side[i] = s0[i]! * (1 - t) + s1[i]! * t;
			const d = side[0]! * way[0]! + side[1]! * way[1]! + side[2]! * way[2]!;
			for (let i = 0; i < 3; i++) side[i]! -= way[i]! * d;
			unit(side);
		}
		setFrame(frame, 0, at, way, side, thick);
		mul(own, 0, frame, 0, set.neckBack[k]!, 0);
		mul(out, o + (BONE.neck + k) * 12, world, 0, own, 0);
	}
	// `at` is the skull's joint now.
	setTurn(frame, 0, at[0]!, at[1]!, at[2]!, pose[P.look]!, pose[P.nod]!, pose[P.tilt]!);
	mul(out, o + BONE.head * 12, world, 0, frame, 0);
	const j = set.jaw;
	setTurn(own, 0, 0, j[1], -j[0], 0, -pose[P.gape]!, 0);
	setTurn(back, 0, 0, -j[1], j[0], 0, 0, 0);
	mul(own, 0, own, 0, back, 0);
	mul(frame, 0, frame, 0, own, 0);
	mul(out, o + BONE.jaw * 12, world, 0, frame, 0);
}

/** Puts a bone that turns about `pivot` (its place at rest) into the trunk's frame. */
function hinge(
	out: Float32Array,
	o: number,
	parent: M,
	pivot: readonly [number, number, number],
	yaw: number,
	pitch: number,
	roll: number,
	size: number
): void {
	setTurn(own, 0, pivot[0], pivot[1], pivot[2], yaw, pitch, roll, size);
	setTurn(back, 0, -pivot[0], -pivot[1], -pivot[2], 0, 0, 0);
	mul(own, 0, own, 0, back, 0);
	mul(own, 0, parent, 0, own, 0);
	mul(out, o, world, 0, own, 0);
}

const arm = new Float64Array(12);
const fore = new Float64Array(12);
const hand = new Float64Array(12);
type Point = readonly [number, number, number];

/** keep = parent, turned about a joint of the wing at rest; the same goes out to the picture. */
function joint(
	out: Float32Array,
	o: number,
	keep: M,
	parent: M,
	at: Point,
	s: number,
	yaw: number,
	pitch: number,
	roll: number,
	size: number
): void {
	setTurn(own, 0, at[0] * s, at[1], at[2], yaw, pitch, roll, size);
	setTurn(back, 0, -at[0] * s, -at[1], -at[2], 0, 0, 0);
	mul(own, 0, own, 0, back, 0);
	mul(keep, 0, parent, 0, own, 0);
	mul(out, o, world, 0, keep, 0);
}

function wing(set: Frameset, pose: Pose, out: Float32Array, o: number, s: 1 | -1): void {
	const { shoulder, elbow, wrist } = set.wing;
	const open = pose[P.open]!;
	const first = o + (s > 0 ? BONE.armR : BONE.armL) * 12;
	const shut = 1 - open;
	const raise = pose[P.raise]!;
	const droop = pose[P.droop]!;
	const sweep = pose[P.sweep]!;
	const twist = pose[P.twist]!;
	// Roll to the right lowers the right side, so raising a wing is a roll away from it.
	const a = s * (1.25 * shut + sweep * 0.25);
	const size = Math.max(Math.min(open * 3, 1), 0.001);
	joint(out, first, arm, body, shoulder, s, a, twist * 0.5, -s * raise, size);
	const b = -s * (2 * shut + sweep * 0.55);
	joint(out, first + 12, fore, arm, elbow, s, b, twist * 0.3, s * droop * 0.55, 1);
	const c = s * (2.5 * shut + sweep * 1.15);
	joint(out, first + 24, hand, fore, wrist, s, c, twist * 0.5, s * droop, 1);
}

/** Hip, ankle and toes: the ankle is the joint that bends backwards, the knee is in the feathers. */
function leg(set: Frameset, pose: Pose, out: Float32Array, o: number, s: 1 | -1): void {
	const { hip, thigh, shank } = set.leg;
	const f = s > 0 ? P.footR : P.footL;
	const first = s > 0 ? BONE.thighR : BONE.thighL;
	const hx = hip[0] * s;
	const hy = hip[1];
	const hz = hip[2];
	const x0 = body[0]! * hx + body[1]! * hy + body[2]! * hz + body[3]!;
	const y0 = body[4]! * hx + body[5]! * hy + body[6]! * hz + body[7]!;
	const z0 = body[8]! * hx + body[9]! * hy + body[10]! * hz + body[11]!;
	// The feet stand on the ground, which is y = 0 of the bird's own place.
	let dx = pose[f]! - x0;
	let dy = pose[f + 2]! - y0;
	let dz = -pose[f + 1]! - z0;
	const far = Math.hypot(dx, dy, dz) || 1e-5;
	const most = (thigh + shank) * 0.998;
	const long = Math.min(Math.max(far, Math.abs(thigh - shank) + 1e-3), most);
	dx *= long / far;
	dy *= long / far;
	dz *= long / far;
	const cos = (thigh * thigh + long * long - shank * shank) / (2 * thigh * long);
	const bend = Math.acos(Math.min(Math.max(cos, -1), 1));
	const flat = Math.hypot(dy, dz) || 1e-5;
	const lean = Math.atan2(dz, -dy) + bend;
	const slope = Math.atan2(dx, flat);
	const down = Math.cos(slope) * thigh;
	const ax = x0 + Math.sin(slope) * thigh;
	const ay = y0 - Math.cos(lean) * down;
	const az = z0 + Math.sin(lean) * down;
	bar(own, x0, y0, z0, ax, ay, az, set.leg.hipAt, s);
	mul(out, o + first * 12, world, 0, own, 0);
	const tx = x0 + dx;
	const ty = y0 + dy;
	const tz = z0 + dz;
	bar(own, ax, ay, az, tx, ty, tz, set.leg.ankleAt, s);
	mul(out, o + (first + 1) * 12, world, 0, own, 0);
	const spread = Math.max(pose[f + 4]!, 0.12);
	setTurn(frame, 0, tx, ty, tz, s * 0.12, pose[f + 3]!, 0);
	for (let r = 0; r < 12; r += 4) frame[r]! *= spread;
	setTurn(back, 0, -hip[0] * s, -set.leg.toeAt[1], -set.leg.toeAt[2], 0, 0, 0);
	mul(own, 0, frame, 0, back, 0);
	mul(out, o + (first + 2) * 12, world, 0, own, 0);
}

/** Where the folded wing's feathers go when it opens: into the trunk. */
const HEART = [0, 0.02, -0.02] as const;

export type Spot = {
	x: number;
	y: number;
	z: number;
	heading: number;
	size: number;
	young?: number;
};

/** Writes all bones of a bird into a row of numbers, ready for the graphics card. */
export function solve(set: Frameset, pose: Pose, spot: Spot, out: Float32Array, o: number): void {
	setTurn(world, 0, spot.x, spot.y, spot.z, spot.heading, 0, 0, spot.size);
	setTurn(
		body,
		0,
		pose[P.right]!,
		pose[P.lift]!,
		-pose[P.push]!,
		pose[P.yaw]!,
		pose[P.pitch]!,
		pose[P.roll]!
	);
	// Puffed feathers make a bird wider and higher, not longer.
	for (let i = 0; i < 12; i++) frame[i] = body[i]!;
	for (let r = 0; r < 12; r += 4) {
		frame[r]! *= pose[P.puff]!;
		frame[r + 1]! *= pose[P.puff]!;
	}
	mul(out, o + BONE.body * 12, world, 0, frame, 0);
	hinge(out, o + BONE.tail * 12, frame, set.tailAt, pose[P.tailSide]!, -pose[P.tailUp]!, 0, 1);
	// A fan widens the tail across.
	for (let r = 0; r < 12; r += 4) out[o + BONE.tail * 12 + r]! *= 1 + pose[P.fan]! * 1.1;
	const shut = Math.max(1 - pose[P.open]! * 2.5, 0.001);
	hinge(out, o + BONE.folded * 12, frame, HEART, 0, 0, 0, shut);
	neck(set, pose, out, o);
	wing(set, pose, out, o, 1);
	wing(set, pose, out, o, -1);
	leg(set, pose, out, o, 1);
	leg(set, pose, out, o, -1);
	out[o + BONES * 12] = pose[P.lid]!;
	out[o + BONES * 12 + 1] = spot.young ?? 0;
}
