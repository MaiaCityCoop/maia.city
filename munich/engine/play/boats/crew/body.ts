// Puts a body into a boat. It is told where the hips sit, how the back leans and what hands and
// feet hold on to; shoulders, elbows and knees follow from the length of the bones, so hands stay
// on oars whatever the oars do. Everything is in the boat's own frame, and nothing is allocated.
import { B, JOINT } from '../../../people/motion/bones';

/** A place to hold: the middle of the fist, and the way along the bar to the outer side. */
export type Grip = { x: number; y: number; z: number; ux: number; uy: number; uz: number };
export type Sitting = {
	/** The hip joints' middle, and where the body faces: 0 to the stern, a half turn to the bow. */
	x: number;
	y: number;
	z: number;
	face: number;
	/** Radians the back leans forward, to its right, and turns to its right. */
	lean: number;
	aside: number;
	twist: number;
	hands: [Grip, Grip];
	/** Ankles: left and right, and how far the toes point up. */
	feet: [number[], number[]];
	toes: number;
	/** How far the elbows and the knees point outwards. */
	elbows: number;
	knees: number;
	/** The head turns to its right and tips up. */
	turn: number;
	tilt: number;
	/** Height as a share of 1.76 m, breadth, the head's own share. */
	scale: number;
	girth: number;
	head: number;
	/** Shoulders broader than ordinary ones, as a share. */
	shoulders: number;
};
const grip = (): Grip => ({ x: 0, y: 0, z: 0, ux: 1, uy: 0, uz: 0 });
export const newSitting = (): Sitting => ({
	...{ x: 0, y: 0, z: 0, face: 0, lean: 0, aside: 0, twist: 0, hands: [grip(), grip()] },
	...{
		feet: [
			[0, 0, 0],
			[0, 0, 0]
		],
		toes: 0,
		elbows: 0.5,
		knees: 0.2,
		turn: 0,
		tilt: 0
	},
	...{ scale: 1, girth: 1, head: 1, shoulders: 0 }
});

/** Numbers of one body: fifteen bones, each three rows of four. */
export const BONES_USED = 15;
export const BODY_FLOATS = BONES_USED * 12;

/** Where the middle of a held bar lies in the hanging right hand, seen from its wrist. */
const PALM = [-0.03, -0.088, 0] as const;

const m9 = () => new Float64Array(9);
const v3 = () => new Float64Array(3);
type M = Float64Array;
const [hips, chest, neck, limb, end] = [m9(), m9(), m9(), m9(), m9()];
const [pHips, pChest, pHead, pRoot, pJoint, pEnd, aim, pole] = Array.from({ length: 8 }, v3) as [
	...[M, M, M, M, M, M, M, M]
];

/** out = parent * (turn about y, then x, then z), in columns. */
function turned(out: M, p: M, x: number, y: number, z: number): void {
	const [cx, sx, cy, sy, cz, sz] = [
		...[Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)]
	] as [number, number, number, number, number, number];
	const l = [
		...[cy * cz + sy * sx * sz, cx * sz, cy * sx * sz - sy * cz],
		...[sy * sx * cz - cy * sz, cx * cz, sy * sz + cy * sx * cz],
		...[sy * cx, -sx, cy * cx]
	];
	for (let c = 0; c < 3; c++)
		for (let r = 0; r < 3; r++)
			out[c * 3 + r] = p[r]! * l[c * 3]! + p[3 + r]! * l[c * 3 + 1]! + p[6 + r]! * l[c * 3 + 2]!;
}
/** out = from + m * (a - b) * scale. */
function carried(out: M, from: M, m: M, a: readonly number[], b: readonly number[], s: number) {
	const [x, y, z] = [(a[0]! - b[0]!) * s, (a[1]! - b[1]!) * s, (a[2]! - b[2]!) * s];
	for (let r = 0; r < 3; r++) out[r] = from[r]! + m[r]! * x + m[3 + r]! * y + m[6 + r]! * z;
}
const unit = (v: M): number => {
	const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
	v[0]! /= l;
	v[1]! /= l;
	v[2]! /= l;
	return l;
};

/** Writes a bone: from the standing body to where it is now. */
function write(
	out: Float32Array,
	at: number,
	bone: number,
	m: M,
	p: M,
	j: readonly number[],
	s: number
) {
	const o = at + bone * 12;
	for (let r = 0; r < 3; r++) {
		const [a, b, c] = [m[r]! * s, m[3 + r]! * s, m[6 + r]! * s];
		out[o + r * 4] = a;
		out[o + r * 4 + 1] = b;
		out[o + r * 4 + 2] = c;
		out[o + r * 4 + 3] = p[r]! - a * j[0]! - b * j[1]! - c * j[2]!;
	}
}

/** Two bones from `pRoot` to `aim`, bent towards `pole`; writes both and leaves the end's turn. */
function bend(
	out: Float32Array,
	at: number,
	names: readonly [number, number],
	joints: readonly [readonly number[], readonly number[], readonly number[]],
	s: number,
	knee: boolean
): void {
	const [j0, j1, j2] = joints;
	const a = Math.hypot(j1[0]! - j0[0]!, j1[1]! - j0[1]!, j1[2]! - j0[2]!) * s;
	const b = Math.hypot(j2[0]! - j1[0]!, j2[1]! - j1[1]!, j2[2]! - j1[2]!) * s;
	const way = end;
	for (let r = 0; r < 3; r++) way[r] = aim[r]! - pRoot[r]!;
	const d0 = Math.hypot(way[0]!, way[1]!, way[2]!) || 1e-6;
	const d = Math.min(Math.max(d0, Math.abs(a - b) + 0.02), (a + b) * 0.998);
	const [tx, ty, tz] = [way[0]! / d0, way[1]! / d0, way[2]! / d0];
	const along = (a * a + d * d - b * b) / (2 * d);
	const out1 = Math.sqrt(Math.max(a * a - along * along, 0));
	const k = pole[0]! * tx + pole[1]! * ty + pole[2]! * tz;
	pole[0]! -= k * tx;
	pole[1]! -= k * ty;
	pole[2]! -= k * tz;
	unit(pole);
	const [ex, ey, ez] = [pole[0]!, pole[1]!, pole[2]!];
	pJoint[0] = pRoot[0]! + tx * along + ex * out1;
	pJoint[1] = pRoot[1]! + ty * along + ey * out1;
	pJoint[2] = pRoot[2]! + tz * along + ez * out1;
	pEnd[0] = pRoot[0]! + tx * d;
	pEnd[1] = pRoot[1]! + ty * d;
	pEnd[2] = pRoot[2]! + tz * d;
	// The hinge: across the bend, to the right of the body for arms and legs alike.
	const sign = knee ? -1 : 1;
	const [hx, hy, hz] = [
		sign * (ey * tz - ez * ty),
		sign * (ez * tx - ex * tz),
		sign * (ex * ty - ey * tx)
	];
	for (let i = 0; i < 2; i++) {
		const [p, q] = i ? [pJoint, pEnd] : [pRoot, pJoint];
		const l = i ? b : a;
		limb[0] = hx;
		limb[1] = hy;
		limb[2] = hz;
		for (let r = 0; r < 3; r++) limb[3 + r] = (p[r]! - q[r]!) / l;
		limb[6] = hy * limb[5]! - hz * limb[4]!;
		limb[7] = hz * limb[3]! - hx * limb[5]!;
		limb[8] = hx * limb[4]! - hy * limb[3]!;
		write(out, at, names[i]!, limb, p, joints[i]!, s);
	}
}

const ARMS = [
	[B.upperL, B.foreL, B.handL, [JOINT.upperL, JOINT.foreL, JOINT.handL]],
	[B.upperR, B.foreR, B.handR, [JOINT.upperR, JOINT.foreR, JOINT.handR]]
] as const;
const LEGS = [
	[B.thighL, B.shinL, B.footL, [JOINT.thighL, JOINT.shinL, JOINT.footL]],
	[B.thighR, B.shinR, B.footR, [JOINT.thighR, JOINT.shinR, JOINT.footR]]
] as const;

/** How far the arms of broad people hang further out; the shader moves the sleeves as much. */
export const broader = ({ girth, shoulders }: { girth: number; shoulders: number }): number =>
	JOINT.upperR[0]! * (girth * (1 + shoulders) - 1);

const own = [v3(), v3(), v3()] as unknown as [number[], number[], number[]];
/** The three joints of a limb as this body has them. */
function joints(limb: readonly (readonly number[])[], out: number, wide: number) {
	for (let k = 0; k < 3; k++) {
		own[k]![0] = limb[k]![0]! * wide + out;
		own[k]![1] = limb[k]![1]!;
		own[k]![2] = limb[k]![2]! * wide;
	}
	return own;
}

/** An arm: the fist closes around its bar, the elbow hangs down and outwards. */
function arm(out: Float32Array, at: number, p: Sitting, i: 0 | 1, root: M): void {
	const [upper, fore, hand, rest] = ARMS[i];
	const g = p.hands[i];
	const side = i ? 1 : -1;
	const [j0, j1, j2] = joints(rest, side * broader(p), 1);
	carried(pRoot, pChest, chest, j0, JOINT.chest, p.scale);
	const l = Math.hypot(g.ux, g.uy, g.uz) || 1;
	const [ux, uy, uz] = [g.ux / l, g.uy / l, g.uz / l];
	// The back of the hand looks to the elbow, hardly raised at the wrist.
	let [bx, by, bz] = [root[6]!, 0.22, root[8]!];
	const k = bx * ux + by * uy + bz * uz;
	[bx, by, bz] = [bx - k * ux, by - k * uy, bz - k * uz];
	const n = Math.hypot(bx, by, bz) || 1;
	[bx, by, bz] = [bx / n, by / n, bz / n];
	const turn = neck;
	turn[3] = bx;
	turn[4] = by;
	turn[5] = bz;
	turn[6] = ux;
	turn[7] = uy;
	turn[8] = uz;
	turn[0] = by * uz - bz * uy;
	turn[1] = bz * ux - bx * uz;
	turn[2] = bx * uy - by * ux;
	const s = p.scale;
	const [px, py] = [PALM[0] * side * s, PALM[1] * s];
	aim[0] = g.x - turn[0]! * px - bx * py;
	aim[1] = g.y - turn[1]! * px - by * py;
	aim[2] = g.z - turn[2]! * px - bz * py;
	for (let r = 0; r < 3; r++)
		pole[r] = root[r]! * side * p.elbows - (r === 1 ? 1 : 0) + root[6 + r]! * 0.45;
	bend(out, at, [upper, fore], [j0, j1, j2], s, false);
	write(out, at, hand, turn, pEnd, j2, s);
}

function leg(out: Float32Array, at: number, p: Sitting, i: 0 | 1, root: M): void {
	const [thigh, shin, foot, rest] = LEGS[i];
	const side = i ? 1 : -1;
	const [j0, j1, j2] = joints(rest, 0, p.girth);
	carried(pRoot, pHips, hips, j0, JOINT.hips, p.scale);
	for (let r = 0; r < 3; r++) {
		aim[r] = p.feet[i][r]!;
		pole[r] = root[r]! * side * p.knees + (r === 1 ? 1 : 0) - root[6 + r]! * 0.7;
	}
	bend(out, at, [thigh, shin], [j0, j1, j2], p.scale, true);
	turned(neck, root, p.toes, -side * p.knees * 0.5, 0);
	write(out, at, foot, neck, pEnd, j2, p.scale);
}

const EYES = [0, 1.655, -0.075];
const root = m9();
/** Writes all bones of a body into `out` from `at` on; the eyes' place comes back in `eyes`. */
export function settle(p: Sitting, out: Float32Array, at: number, eyes?: M): void {
	const [c, s] = [Math.cos(p.face), Math.sin(p.face)];
	root.set([c, 0, -s, 0, 1, 0, s, 0, c]);
	const { scale } = p;
	pHips[0] = p.x;
	pHips[1] = p.y;
	pHips[2] = p.z;
	turned(hips, root, -p.lean * 0.4, 0, -p.aside * 0.4);
	write(out, at, B.hips, hips, pHips, JOINT.hips, scale);
	carried(pChest, pHips, hips, JOINT.chest, JOINT.hips, scale);
	turned(chest, hips, -p.lean * 0.6, -p.twist, -p.aside * 0.6);
	write(out, at, B.chest, chest, pChest, JOINT.chest, scale);
	carried(pHead, pChest, chest, JOINT.head, JOINT.chest, scale);
	// The head stays nearly level while the back swings.
	turned(neck, chest, p.lean * 0.72 + p.tilt, -p.turn, p.aside * 0.6);
	write(out, at, B.head, neck, pHead, JOINT.head, scale);
	if (eyes) carried(eyes, pHead, neck, EYES, JOINT.head, scale * p.head);
	for (const i of [0, 1] as const) arm(out, at, p, i, root);
	for (const i of [0, 1] as const) leg(out, at, p, i, root);
}
