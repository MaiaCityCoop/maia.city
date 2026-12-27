// How people in games stand, run, kick and strike: each movement is a few moments with the place of
// hips, hands and feet, and what lies between them follows a smooth line. Elbows and knees come
// from the length of the bones (play/boats/crew/body.ts), so feet stay on the ground.
import { type ClipName, WHEN } from '../door/contract';

export type V3 = readonly [number, number, number];
/** Metres on a body of 1.76 m: x to its right, y up, z behind it. */
export type Moment = {
	hips: V3;
	/** Leans forward, to its right; turns to its right. */
	lean: number;
	aside: number;
	twist: number;
	left: V3;
	right: V3;
	/** What the fists would hold runs this way, to where the little finger is. */
	barL: V3;
	barR: V3;
	/** The ankles, and how far both feet point up. */
	footL: V3;
	footR: V3;
	toes: number;
	elbows: number;
	knees: number;
	/** The head turns to its right and tips up. */
	turn: number;
	tilt: number;
};

export const STAND: Moment = {
	...{ hips: [0.02, 0.938, 0], lean: 0.02, aside: 0, twist: 0 },
	...{ left: [-0.22, 0.83, -0.05], right: [0.22, 0.83, -0.04] },
	...{ barL: [0.25, -0.1, 1], barR: [-0.25, -0.1, 1] },
	...{ footL: [-0.12, 0.085, -0.03], footR: [0.11, 0.085, 0.04] },
	...{ toes: 0, elbows: 0.45, knees: 0.25, turn: 0, tilt: 0 }
};
/** Knees bent, weight on the balls of the feet, a paddle or both hands before the body. */
export const READY: Moment = {
	...{ hips: [0, 0.83, 0.1], lean: 0.42, aside: 0, twist: 0 },
	...{ left: [-0.24, 1.02, -0.34], right: [0.24, 1.0, -0.38] },
	...{ barL: [0.3, -0.7, 0.4], barR: [-0.15, -0.55, 0.8] },
	...{ footL: [-0.27, 0.095, -0.02], footR: [0.27, 0.095, 0.04] },
	...{ toes: -0.08, elbows: 0.6, knees: 0.35, turn: 0, tilt: 0.12 }
};
export const SIT: Moment = {
	...{ hips: [0, 0.56, 0.05], lean: 0.1, aside: 0, twist: 0 },
	...{ left: [-0.13, 0.7, -0.3], right: [0.13, 0.7, -0.28] },
	...{ barL: [-1, 0, 0.2], barR: [1, 0, 0.2] },
	...{ footL: [-0.12, 0.085, -0.4], footR: [0.13, 0.085, -0.34] },
	...{ toes: 0, elbows: 0.7, knees: 0.25, turn: 0, tilt: 0 }
};

export const flat = (m: Moment): number[] => [
	...[...m.hips, m.lean, m.aside, m.twist, ...m.left, ...m.right, ...m.barL, ...m.barR],
	...[...m.footL, ...m.footR, m.toes, m.elbows, m.knees, m.turn, m.tilt]
];

type Step = [second: number, from: Moment | null, change?: Partial<Moment>];
/** A movement that is done once: moments and their seconds. */
export type Once = { long: number; at: number[]; rows: number[][] };
/** `null` goes on from the moment before. */
function once(...steps: Step[]): Once {
	let last = STAND;
	const rows = steps.map(([, from, change]) => flat((last = { ...(from ?? last), ...change })));
	return { long: steps.at(-1)![0], at: steps.map(([t]) => t), rows };
}

export const ONCE: Partial<Record<ClipName, Once>> = {
	// The left foot stands beside the ball, the right one swings through it.
	kick: once(
		[0, STAND],
		[
			0.16,
			STAND,
			{
				hips: [-0.06, 0.88, -0.05],
				lean: -0.05,
				twist: 0.35,
				footL: [-0.13, 0.085, -0.18],
				footR: [0.13, 0.42, 0.42],
				toes: -0.3,
				left: [-0.55, 1.15, -0.25],
				right: [0.4, 0.98, 0.25]
			}
		],
		[
			WHEN.kick,
			null,
			{
				hips: [-0.08, 0.9, -0.12],
				lean: -0.02,
				twist: -0.1,
				footR: [0.07, 0.14, -0.4],
				toes: -0.45,
				left: [-0.6, 1.1, 0.1],
				right: [0.34, 0.95, 0.05]
			}
		],
		[
			0.45,
			null,
			{
				hips: [-0.06, 0.93, -0.16],
				lean: -0.18,
				twist: -0.35,
				footR: [0, 0.6, -0.78],
				toes: -0.2,
				left: [-0.5, 1.05, 0.25],
				right: [0.3, 1.05, -0.3]
			}
		],
		[0.66, null, { lean: 0.08, twist: -0.1, footR: [0.1, 0.2, -0.45], toes: 0 }],
		[0.95, STAND]
	),
	throw: once(
		[0, STAND],
		[
			0.3,
			STAND,
			{
				hips: [0.05, 0.9, 0.08],
				lean: -0.14,
				twist: 0.75,
				footL: [-0.12, 0.085, -0.34],
				footR: [0.14, 0.085, 0.16],
				right: [0.42, 1.5, 0.28],
				barR: [-0.2, 0.9, 0.1],
				left: [-0.2, 1.35, -0.5]
			}
		],
		[
			WHEN.throw,
			null,
			{
				hips: [0, 0.9, -0.1],
				lean: 0.1,
				twist: -0.2,
				right: [0.24, 1.78, -0.42],
				barR: [-0.4, 0.4, 0.6],
				left: [-0.36, 1.05, -0.15]
			}
		],
		[
			0.72,
			null,
			{
				hips: [0, 0.88, -0.14],
				lean: 0.42,
				twist: -0.6,
				right: [-0.02, 1.02, -0.55],
				barR: [0.4, 0, 1],
				left: [-0.36, 0.95, 0.1]
			}
		],
		[1.15, STAND]
	),
	strike: once(
		[0, READY],
		[
			0.17,
			READY,
			{
				hips: [0.07, 0.83, 0.1],
				lean: 0.3,
				twist: 0.8,
				right: [0.62, 0.98, 0.1],
				barR: [-0.8, -0.1, 0.5],
				left: [-0.1, 1.08, -0.42]
			}
		],
		[
			WHEN.strike,
			null,
			{
				hips: [-0.02, 0.85, 0.02],
				twist: 0.05,
				right: [0.45, 1.12, -0.42],
				barR: [-0.85, -0.05, 0.3],
				left: [-0.28, 1.08, -0.25]
			}
		],
		[
			0.45,
			null,
			{
				hips: [-0.06, 0.87, 0],
				twist: -0.55,
				right: [-0.06, 1.48, -0.42],
				barR: [0.2, -0.9, 0.35],
				left: [-0.36, 1.05, -0.08]
			}
		],
		[0.78, READY]
	),
	backhand: once(
		[0, READY],
		[
			0.14,
			READY,
			{ lean: 0.36, twist: -0.4, right: [-0.12, 0.98, -0.26], barR: [0.9, -0.1, 0.35] }
		],
		[
			WHEN.backhand,
			null,
			{ hips: [0, 0.85, 0.05], twist: -0.05, right: [0.12, 1.13, -0.5], barR: [0.85, -0.25, 0.4] }
		],
		[0.42, null, { twist: 0.3, right: [0.46, 1.32, -0.45], barR: [0.1, -0.8, 0.6] }],
		[0.74, READY]
	),
	// The ball leaves the open left hand and falls to the paddle.
	serve: once(
		[0, READY, { left: [-0.06, 1.12, -0.46], barL: [-1, 0, 0.1], right: [0.2, 1.08, -0.3] }],
		[0.28, null, { left: [-0.06, 1.02, -0.46], twist: 0.3, right: [0.36, 1.05, -0.12] }],
		[
			0.42,
			null,
			{
				left: [-0.08, 1.4, -0.45],
				twist: 0.6,
				right: [0.5, 1.12, 0.12],
				barR: [-0.7, -0.4, 0.4],
				tilt: 0.35
			}
		],
		[
			WHEN.serve,
			null,
			{
				left: [-0.32, 1.08, -0.2],
				twist: 0,
				right: [0.12, 1.12, -0.5],
				barR: [-0.8, 0.1, 0.4],
				tilt: 0
			}
		],
		[0.92, null, { twist: -0.4, right: [-0.16, 1.1, -0.48] }],
		[1.2, READY]
	),
	cheer: once(
		[0, STAND],
		[
			0.28,
			STAND,
			{
				hips: [0, 0.95, 0],
				lean: -0.1,
				left: [-0.4, 1.95, -0.1],
				right: [0.42, 1.98, -0.08],
				barL: [0.2, 0.9, 0.2],
				barR: [-0.2, 0.9, 0.2],
				tilt: 0.2
			}
		],
		[0.55, null, { hips: [0, 0.9, 0], left: [-0.36, 1.72, -0.2], right: [0.38, 1.74, -0.18] }],
		[0.8, null, { hips: [0, 0.95, 0], left: [-0.42, 1.96, -0.08], right: [0.44, 2, -0.06] }],
		[1.1, null, { hips: [0, 0.91, 0], left: [-0.36, 1.74, -0.2], right: [0.38, 1.76, -0.18] }],
		[1.7, STAND]
	),
	shake: once(
		[0, STAND],
		[0.25, STAND, { turn: -0.45, tilt: -0.16, lean: 0.08 }],
		[0.55, null, { turn: 0.45 }],
		[0.85, null, { turn: -0.38 }],
		[1.15, null, { turn: 0.28 }],
		[1.45, null, { turn: -0.1 }],
		[1.8, STAND]
	),
	pick: once(
		[0, STAND],
		[
			WHEN.pick,
			STAND,
			{
				hips: [0, 0.6, 0.24],
				lean: 1.05,
				right: [0.1, 0.12, -0.4],
				barR: [0.6, -0.2, 0.7],
				left: [-0.2, 0.5, -0.2],
				knees: 0.5,
				footL: [-0.16, 0.085, -0.14],
				footR: [0.15, 0.12, 0.16]
			}
		],
		[0.66, null, {}],
		[1.2, STAND]
	),
	catch: once(
		[0, STAND],
		[
			WHEN.catch,
			STAND,
			{
				hips: [0, 0.9, 0.05],
				lean: 0.12,
				left: [-0.12, 1.3, -0.5],
				right: [0.12, 1.3, -0.5],
				barL: [-0.3, -0.9, 0],
				barR: [0.3, -0.9, 0]
			}
		],
		[0.42, null, { lean: 0.2, left: [-0.12, 1.14, -0.27], right: [0.12, 1.14, -0.27] }],
		[1, STAND]
	),
	jump: once(
		[0, STAND],
		[
			0.2,
			STAND,
			{ hips: [0, 0.74, 0.1], lean: 0.45, left: [-0.3, 0.8, 0.25], right: [0.3, 0.8, 0.25] }
		],
		[
			WHEN.jump,
			null,
			{
				hips: [0, 1.06, 0],
				lean: 0.05,
				left: [-0.35, 1.6, -0.25],
				right: [0.35, 1.6, -0.25],
				footL: [-0.12, 0.2, 0.02],
				footR: [0.12, 0.2, 0.05],
				toes: -0.7
			}
		],
		[
			0.5,
			null,
			{
				hips: [0, 1.28, 0],
				left: [-0.36, 1.98, -0.2],
				right: [0.38, 2.02, -0.2],
				footL: [-0.12, 0.42, 0.08],
				footR: [0.12, 0.42, 0.12]
			}
		],
		[
			0.72,
			null,
			{
				hips: [0, 0.86, 0.05],
				lean: 0.3,
				left: [-0.4, 1.2, -0.2],
				right: [0.4, 1.2, -0.2],
				footL: [-0.14, 0.085, 0],
				footR: [0.14, 0.085, 0.02],
				toes: 0
			}
		],
		[1.05, STAND]
	),
	// To something as high as a hip: the back bends, both hands go to it and stay for a moment.
	reach: once(
		[0, STAND],
		[
			WHEN.reach,
			STAND,
			{
				hips: [0, 0.75, 0.2],
				lean: 0.92,
				right: [0.12, 0.5, -0.46],
				left: [-0.12, 0.5, -0.46],
				knees: 0.4,
				footL: [-0.13, 0.085, -0.05],
				footR: [0.13, 0.085, 0.05],
				tilt: 0.15
			}
		],
		[0.6, null, {}],
		[1.15, STAND]
	)
};
