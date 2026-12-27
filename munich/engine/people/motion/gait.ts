// A walk built from the feet up. While a foot is down it moves back exactly as fast as the body
// goes forward, so it stays put on the pavement; hips and knees follow from where the feet are.
import { B, JOINT, moved, type Pose, solve } from './bones';
import { between } from '../random';

/** Share of a stride a foot is on the ground, and how the heel strikes and lifts. */
const DOWN = 0.6;
const THIGH = JOINT.thighL[1] - JOINT.shinL[1];
const SHIN = JOINT.shinL[1] - JOINT.footL[1];
const ANKLE = JOINT.footL[1];
const HEEL = 0.063;
const BALL = -0.147;
const STRIKE = 0.3;
const PUSH = -0.85;

const ease = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const frac = (v: number) => v - Math.floor(v);

type Foot = { y: number; z: number; pitch: number };

/** The ankle of a foot that is down: it rolls over the heel, lies flat, then rolls over the ball. */
function standing(p: number, stride: number): Foot {
	const pitch = STRIKE * (1 - ease(0, 0.09, p)) + PUSH * ease(0.34, DOWN + 0.03, p);
	const flat = -stride * DOWN * 0.42 + stride * p;
	const pivot = pitch > 0 ? HEEL : BALL;
	const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
	return { y: ANKLE * c + pivot * s, z: flat + pivot + ANKLE * s - pivot * c, pitch };
}

export function footAt(phase: number, stride: number): Foot {
	const p = frac(phase);
	if (p <= DOWN) return standing(p, stride);
	const u = (p - DOWN) / (1 - DOWN);
	const [a, b] = [standing(DOWN, stride), standing(0, stride)];
	const pull = stride * (1 - DOWN);
	const [u2, u3] = [u * u, u * u * u];
	const z =
		(2 * u3 - 3 * u2 + 1) * a.z +
		(u3 - 2 * u2 + u) * pull +
		(3 * u2 - 2 * u3) * b.z +
		(u3 - u2) * pull;
	return {
		y: between(a.y, b.y, ease(0, 1, u)) + 0.035 * Math.sin(Math.PI * Math.min(u * 1.15, 1)),
		z,
		pitch: between(a.pitch, b.pitch, ease(0, 0.85, u))
	};
}

type Leg = { thigh: number; knee: number };
function reach(down: number, ahead: number): Leg {
	const far = Math.min(Math.hypot(down, ahead), (THIGH + SHIN) * 0.9995);
	const line = Math.atan2(ahead, down);
	const top = (THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far);
	const bend = (THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN);
	return {
		thigh: line + Math.acos(Math.min(top, 1)),
		knee: Math.acos(Math.max(bend, -1)) - Math.PI
	};
}

/** The whole body at a moment of its stride; phase 0 is the left heel touching down. */
export function walkPose(phase: number, stride: number): Pose {
	const turn = phase * Math.PI * 2;
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	const brisk = stride / 1.4;
	// The hips swing over the straight leg like a pendulum: lowest when both feet are down.
	const [low, rise] = [0.0225 + 0.0444 * (stride - 1.24), 0.0185 + 0.0415 * (stride - 1.24)];
	const pose: Pose = {
		shift: [-0.017 * s, -low - rise * Math.cos((phase - 0.01) * Math.PI * 4), 0],
		hips: [-0.03, -0.085 * brisk * c, -0.045 * s],
		chest: [-0.03 * brisk, 0.17 * brisk * c, 0.055 * s],
		head: [0.035, -0.08 * c, 0],
		upperL: [-0.36 * brisk * c - 0.04, 0, -0.05],
		upperR: [0.36 * brisk * c - 0.04, 0, 0.05],
		foreL: [0.3 - 0.17 * brisk * c, 0, 0.055],
		foreR: [0.3 + 0.17 * brisk * c, 0, -0.055],
		handL: [0.05, 0, 0],
		handR: [0.05, 0, 0]
	};
	const bones = solve(pose);
	const leg = (side: 'L' | 'R') => {
		const foot = footAt(side === 'L' ? phase : phase + 0.5, stride);
		const hip = moved(bones[B.hips]!, JOINT[`thigh${side}`]);
		const { thigh, knee } = reach(hip.y - foot.y, hip.z - foot.z);
		const inward = side === 'L' ? 0.035 : -0.035;
		pose[`thigh${side}`] = [thigh + 0.03, 0.085 * brisk * c, inward + 0.045 * s];
		pose[`shin${side}`] = [knee, 0, 0];
		pose[`foot${side}`] = [foot.pitch - thigh - knee, side === 'L' ? 0.1 : -0.1, 0];
	};
	leg('L');
	leg('R');
	return pose;
}

/** Strides of the three walks for a body of 1.76 m, slow to brisk. */
export const STRIDES = [1.24, 1.42, 1.6] as const;
/** People lengthen their stride as they speed up; this is the walk that suits a pace. */
export const strideFor = (pace: number) => (pace < 1.24 ? 0 : pace < 1.5 ? 1 : 2);
