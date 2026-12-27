// How people sit on the rides, as rows of a table the graphics card reads: the way of sitting of
// each seat, with palms that really lie on the bar, the chain or the wheel before it (kinds.ts says
// where), and the same body with its arms in the air.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { B, BONES, JOINT, type Pose, solve } from '../../../people/motion/bones';
import { type Arm, QUIET, settle, type V3 } from '../../inside/life/limbs';
import type { Holds, Mate, Riding } from '../kinds';

export type Manner = NonNullable<Mate['pose']>;
/** From a cushion to where the feet of the model would stand. */
export const DOWN = 0.46;
/** Rows of one way of sitting: hands on the bar, half way up, all the way up. */
export const STAGES = 3;
export const WIDE = BONES.length * 3;

type Arms = { right: Arm; left: Arm };
const other = ({ palm, face, elbow }: Arm): Arm => ({
	palm: [-palm[0], palm[1], palm[2]],
	face: [-face[0], face[1], face[2]],
	elbow: [-elbow[0], elbow[1], elbow[2]]
});
const both = (right: Arm): Arms => ({ right, left: other(right) });
const HALF: Arm = { palm: [0.27, 1.2, -0.46], face: [0, -0.7, -0.7], elbow: [1, -0.5, 0] };
const HIGH: Arm = { palm: [0.33, 1.6, -0.14], face: [-0.25, 0, -1], elbow: [1, 0, 0.25] };

const OUT: V3 = [0.9, -0.3, 0.6];
const lap = (x: number, y: number, z: number, face: V3 = [0, -1, -0.1], elbow = OUT): Arm => ({
	palm: [x, y, -z],
	face,
	elbow
});
/** What hands do that have nothing to hold: on the thighs, folded in the lap, one at the edge of the
 * seat, one that helps to tell something. */
const IDLE: readonly Arms[] = [
	{ right: lap(0.12, 0.655, 0.35), left: other(lap(0.08, 0.66, 0.24, [-0.2, -1, 0])) },
	{
		right: lap(0.015, 0.672, 0.2, [-0.45, -0.9, 0.1]),
		left: other(lap(0.03, 0.645, 0.22, [-0.5, -0.8, 0.2]))
	},
	{ right: lap(0.27, 0.56, 0.1, [-0.2, -1, 0], [0.6, 0, 1]), left: other(lap(0.1, 0.655, 0.3)) },
	{
		right: lap(0.17, 0.93, 0.33, [-0.8, 0.2, 0.3], [0.7, -0.7, 0.3]),
		left: other(lap(0.05, 0.66, 0.26, [-0.3, -1, 0]))
	}
];
/** No two sit alike: how trunk, head and legs of each way differ from the plain one. */
export const WAYS = IDLE.length;
const BENT: readonly Pose[] = [
	{ chest: [0.02, 0.05, 0.015], thighL: [0, 0.03, 0], shinL: [0.12, 0, 0], shinR: [-0.1, 0, 0] },
	{
		chest: [-0.09, -0.08, -0.02],
		head: [0.05, 0.08, 0],
		thighL: [0, -0.09, 0],
		thighR: [0, 0.09, 0]
	},
	{
		chest: [0.05, -0.12, 0.05],
		head: [-0.03, 0.05, -0.03],
		shinL: [-0.22, 0, 0],
		shinR: [0.2, 0, 0]
	},
	{ chest: [-0.05, 0.14, -0.03], head: [0, 0.1, 0.03], thighR: [0, -0.12, 0], shinR: [0.1, 0, 0] }
];
function bent(pose: Pose, way: number, share: number): Pose {
	const out: Record<string, unknown> = { ...pose };
	for (const [bone, turn] of Object.entries(BENT[way]!) as [keyof Pose, V3][]) {
		const [x, y, z] = (pose[bone] ?? [0, 0, 0]) as V3;
		out[bone] = [x + share * turn[0], y + share * turn[1], z + share * turn[2]];
	}
	return out as Pose;
}

/** Told from the cushion, x to the right of a body, ahead of it; here ahead is towards -z. */
function onBar({ at: [x, y, z], way, thick }: NonNullable<Holds['hands']>, flat?: boolean): Arm {
	const middle: V3 = [x, y + DOWN, -z];
	const [across, up, along] = way.map(Math.abs) as [number, number, number];
	// A bar across is taken from above, the fingers down its far side; one that stands from its own
	// side; a rail beside one from above.
	const face: V3 = flat
		? [0, -1, 0]
		: up > 0.5
			? [-0.75, 0, -0.65]
			: across > along
				? [0, -0.93, 0.36]
				: [-0.3, -0.95, 0];
	// A flat hand lies on it, a closed one has it in its middle.
	const off = flat ? thick + 0.002 : 0;
	const long = Math.hypot(...face);
	const palm = middle.map((v, k) => v - (face[k]! / long) * off) as unknown as V3;
	return {
		palm,
		face,
		elbow: across > up && across > along ? [0.4, -0.9, 0.3] : [0.75, -0.85, 0.35]
	};
}
/** The roots of the fingers of a right hand on the standing body: the middle of the hand there, and
 * where the thumb begins. From here on close.glsl.ts winds the fingers round what they hold. */
export const KNUCKLE = { x: 0.1885, y: 0.802, z: -0.004, thumb: -0.0435 } as const;
/** Half a finger, and how far a wrist bends. */
const [FINGER, BENDS] = [0.0095, 0.95];
/** How wide the circle of the fingers is round something. */
const roundOf = (thick: number): number => thick + FINGER;
/** Bends the wrist until the palm lies on what it holds and the fingers go round it, not along it,
 * and gives where that has taken the palm. */
function laid(bones: Matrix4[], right: boolean, { face }: Arm, bar: V3, thick: number): Vector3 {
	const side = right ? 1 : -1;
	const hand = bones[right ? B.handR : B.handL]!;
	const wrist = new Vector3(...(right ? JOINT.handR : JOINT.handL)).applyMatrix4(hand);
	const basis = (palm: Vector3, fingers: Vector3) => {
		const y = fingers.addScaledVector(palm, -fingers.dot(palm)).normalize();
		return new Matrix4().makeBasis(palm, y, palm.clone().cross(y));
	};
	const fingers = new Vector3(0, -1, 0).transformDirection(hand);
	const now = basis(new Vector3(-side, 0, 0).transformDirection(hand), fingers.clone());
	const along = new Vector3(...bar).normalize();
	fingers.addScaledVector(along, -fingers.dot(along));
	const want = basis(new Vector3(...face).normalize(), fingers);
	const turn = new Quaternion().setFromRotationMatrix(want.multiply(now.transpose()));
	const angle = 2 * Math.acos(Math.min(Math.abs(turn.w), 1));
	const part = new Quaternion().slerp(turn, Math.min(1, BENDS / Math.max(angle, 1e-6)));
	hand
		.premultiply(new Matrix4().makeTranslation(-wrist.x, -wrist.y, -wrist.z))
		.premultiply(new Matrix4().makeRotationFromQuaternion(part))
		.premultiply(new Matrix4().makeTranslation(wrist.x, wrist.y, wrist.z));
	return new Vector3((KNUCKLE.x - roundOf(thick)) * side, KNUCKLE.y, KNUCKLE.z).applyMatrix4(hand);
}
/** A body whose palms lie on something: the arm comes after what the wrist has moved. */
function holding(pose: Pose, arms: Arms, bar?: V3, thick = 0): Matrix4[] {
	const mug = { palm: [0, 1, 0], handle: [1, 0, 0], tip: 0 } as const;
	let ask = arms;
	let bones: Matrix4[] = [];
	for (let round = 0; round < (bar ? 14 : 1); round++) {
		bones = settle({ pose, ...ask, mug, say: QUIET });
		if (!bar) break;
		const after = (right: boolean, from: Arm, want: Arm): Arm => {
			const got = laid(bones, right, want, bar, thick).toArray();
			// By part of the way: the forearm turns with every step, and whole ones overshoot.
			const palm = from.palm.map((v, k) => v + 0.6 * (want.palm[k]! - got[k]!)) as unknown as V3;
			return { ...from, palm };
		};
		ask = {
			right: after(true, ask.right, arms.right),
			left: after(false, ask.left, arms.left)
		};
	}
	return bones;
}
/** What the hands of a manner do on this ride. */
function armsOf(manner: Manner, { holds }: Riding, way: number): Arms | null {
	if (manner === 'horn' || manner === 'mat') return null;
	if (manner === 'rest' || !holds?.hands) return IDLE[way]!;
	return both(onBar(holds.hands, holds.hands.flat));
}

/** The rows of a manner on a ride, bone by bone as people/motion/clips.ts lays them out. */
export function rowsFor(manner: Manner, pose: Pose, ride: Riding, way = 0): Float32Array {
	const out = new Float32Array(WIDE * STAGES * 4);
	const up = manner === 'horn' ? null : [HALF, HIGH].map(both);
	const hands = ride.holds?.hands;
	const grips = manner !== 'rest' && manner !== 'mat' && manner !== 'horn' && hands && !hands.flat;
	// Whoever holds on has less freedom to lean about.
	const own = bent(pose, way, grips ? 0.4 : 1);
	const bar: V3 = hands ? [hands.way[0], hands.way[1], -hands.way[2]] : [1, 0, 0];
	const stages = [armsOf(manner, ride, way), up?.[0] ?? null, up?.[1] ?? null];
	stages.forEach((arms, stage) => {
		// Only what is held asks for the wrist: in the air and in the lap a hand hangs as it likes.
		const holds = stage === 0 && grips;
		const bones = arms ? holding(own, arms, holds ? bar : undefined, hands?.thick) : solve(own);
		// In place of a held thing's matrix: how far the fingers are closed, and round how much.
		out.set(
			[holds && arms ? 1 : 0, roundOf(hands?.thick ?? 0.02)],
			(stage * WIDE + B.held * 3) * 4
		);
		bones.forEach(({ elements: e }, i) => {
			if (i === B.prop || i === B.held) return;
			for (let r = 0; r < 3; r++)
				for (let c = 0; c < 4; c++)
					out[((stage * WIDE + i * 3 + r) * 4 + c) as number] = e[c * 4 + r]!;
		});
	});
	return out;
}
