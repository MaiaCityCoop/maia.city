// The skeleton of the one who looks: a body of 1.80 m with every joint of its hands. A joint that
// bends far has a second bone that turns only half as much; what lies around it keeps its flesh
// instead of collapsing like a drinking straw.
import { add, HAND, jointsOf, THUMB_ROOT, type V3 } from './hand/measure';

/** Which bones hold a corner, and how much. */
export type Hold = readonly (readonly [bone: number, share: number])[];

/** Heights and lengths of a body of 1.80 m in its shoes, in metres. */
export const BODY = {
	eye: 1.7,
	skull: 1.625,
	neck: 1.52,
	chest: 1.15,
	hips: 0.99,
	shoulder: [0.186, 1.462, 0.012] as V3,
	/** Where the collar bone turns. */
	collar: [0.03, 1.44, 0] as V3,
	upper: 0.305,
	fore: 0.262,
	hip: [0.092, 0.94, 0] as V3,
	thigh: 0.443,
	shin: 0.402,
	ankle: 0.095,
	/** From the ankle to where the toes bend, and to the heel. */
	ball: 0.132,
	heel: 0.066
} as const;

const TRUNK = ['hips', 'belly', 'chest', 'neck', 'head'] as const;
const SIDE = [
	'collar',
	'upper',
	'elbow',
	'fore',
	/** Turns half as far as the hand does, like the two bones of a forearm. */
	'twist',
	'thigh',
	'knee',
	'shin',
	'foot',
	'toes'
] as const;
export type TrunkBone = (typeof TRUNK)[number];
export type SideBone = (typeof SIDE)[number];

/** Hand, three bones and two halves of the thumb, three and three of each finger. */
export const HAND_BONES = 30;
export const PER_SIDE = SIDE.length + HAND_BONES;
export const BONES = TRUNK.length + 2 * PER_SIDE;

export const trunk = (b: TrunkBone): number => TRUNK.indexOf(b);
/** Bones of the right side; the left one's follow in the same order. */
export const right = (b: SideBone): number => TRUNK.length + SIDE.indexOf(b);
/** The first bone of the right hand, and the hand itself. */
export const PALM = TRUNK.length + SIDE.length;

export const mirrored = (hold: Hold): Hold =>
	hold.map(([b, w]) => [b < TRUNK.length ? b : b + PER_SIDE, w] as const);

/** Numbers within a hand: the bone after joint `j` of finger `i`, and the half bone of that joint. */
export const boneOf = (i: number, j: number): number =>
	i ? 1 + 5 + (i - 1) * 6 + j * 2 + 1 : 3 + j * 2;
export const halfOf = (i: number, j: number): number => boneOf(i, j) - 1;
/** The thumb's own long bone in the palm. */
export const THUMB = 1;

export const WRIST: V3 = [
	BODY.shoulder[0],
	BODY.shoulder[1] - BODY.upper - BODY.fore,
	BODY.shoulder[2]
];

/** A place of the right hand (millimetres) in the standing body: fingers down, thumb ahead. */
export const handToBody = (p: V3): V3 => [
	WRIST[0] + p[2] / 1000,
	WRIST[1] - p[1] / 1000,
	WRIST[2] + p[0] / 1000
];
/** A direction of the right hand in the standing body. */
export const handWay = (p: V3): V3 => [p[2], -p[1], p[0]];

/** Where a finger's joints lie in the standing body, with the axes they turn about. */
export type Joint = { at: V3; side: V3; up: V3 };
export const JOINTS: readonly (readonly Joint[])[] = HAND.map((f) =>
	jointsOf(f).map((t) => ({
		at: handToBody(add(f.base, f.way, t)),
		side: handWay(f.side),
		up: handWay(f.up)
	}))
);
const { side, up } = HAND[0]!;
export const THUMB_JOINT: Joint = {
	at: handToBody(THUMB_ROOT),
	side: handWay(side),
	up: handWay(up)
};
