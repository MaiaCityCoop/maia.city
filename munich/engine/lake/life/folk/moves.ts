// What people at a lake do that people in streets do not: run, crouch at the edge, throw bread,
// read. munich/engine/people keeps its movements in one table of poses; this makes a copy of that
// table and puts these moves in the rows of moves nobody here uses, so its shaders stay as they
// are. A run takes the row of the brisk walk, and its stride with it: a slow jog of 1.6 metres.
import { B, JOINT, moved, type Pose, solve } from '../../../people/motion/bones';
import { bakePoses, clip, CLIPS, WIDTH } from '../../../people/motion/clips';
import { STANCES } from '../../../people/motion/stances';

/** Whose rows are used for what, by the names the people's own code knows. */
export const MOVE = {
	run: 'walk2',
	crouch: 'walk0',
	feed: 'dine',
	read: 'rest',
	dogEager: 'dogStand'
};
/** Metres of a jogger's stride and the pace that suits it. */
export const JOG = { stride: 1.6, pace: 2.2 };

const TAU = Math.PI * 2;
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const frac = (v: number) => v - Math.floor(v);

/** A closed curve through a few moments of a stride. */
function through(keys: readonly (readonly [at: number, value: number])[], phase: number): number {
	const p = frac(phase);
	const n = keys.length;
	let i = keys.findIndex(([at]) => at > p) - 1;
	if (i < -1) i = n - 1;
	const get = (k: number) => {
		const lap = Math.floor(k / n);
		const [at, v] = keys[k - lap * n]!;
		return [at + lap, v] as const;
	};
	const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
	const t = (p - b[0]) / (c[0] - b[0]);
	const wide = c[0] - b[0];
	const m0 = ((c[1] - a[1]) / (c[0] - a[0])) * wide;
	const m1 = ((d[1] - b[1]) / (d[0] - b[0])) * wide;
	const [t2, t3] = [t * t, t * t * t];
	return (
		(2 * t3 - 3 * t2 + 1) * b[1] +
		(t3 - 2 * t2 + t) * m0 +
		(3 * t2 - 2 * t3) * c[1] +
		(t3 - t2) * m1
	);
}

/** Share of a stride one foot is down; the rest it is in the air, twice with the other one. */
const DOWN = 0.36;
// Moments of a leg from the foot's landing on, in radians: thigh ahead, knee bent, foot to ground.
const THIGH = [
	[0, 0.36],
	[0.15, 0.08],
	[0.36, -0.25],
	[0.6, 0.24],
	[0.82, 0.56]
] as const;
const KNEE = [
	[0, -0.27],
	[0.13, -0.52],
	[0.36, -0.24],
	[0.58, -1.5],
	[0.82, -0.85]
] as const;
const FOOT = [
	[0, 0.08],
	[0.12, 0],
	[0.26, -0.18],
	[0.37, -0.95],
	[0.62, -0.9],
	[0.85, 0.1]
] as const;

/** Lowest point of either sole in a pose. */
function soles(pose: Pose): number {
	const bones = solve(pose);
	let low = 9;
	for (const side of ['L', 'R'] as const) {
		const x = JOINT[`foot${side}`][0];
		for (const z of [0.063, -0.147, -0.205])
			low = Math.min(low, moved(bones[B[`foot${side}`]]!, [x, 0, z]).y);
	}
	return low;
}

export function run(phase: number): Pose {
	const a = phase * TAU;
	const c = Math.cos(a - 0.5);
	const pose: Pose = {
		hips: [-0.1, -0.12 * c, 0.05 * Math.sin(a)],
		chest: [-0.1, 0.26 * c, -0.05 * Math.sin(a)],
		head: [0.14, -0.14 * c, 0],
		upperL: [-0.1 - 0.55 * c, 0, -0.16],
		upperR: [-0.1 + 0.55 * c, 0, 0.16],
		foreL: [1.52 - 0.22 * c, -0.42, 0],
		foreR: [1.52 + 0.22 * c, 0.42, 0]
	};
	for (const side of ['L', 'R'] as const) {
		const p = side === 'L' ? phase : phase + 0.5;
		const [thigh, knee] = [through(THIGH, p), through(KNEE, p)];
		pose[`thigh${side}`] = [thigh + 0.1, 0, side === 'L' ? 0.03 : -0.03];
		pose[`shin${side}`] = [knee, 0, 0];
		pose[`foot${side}`] = [through(FOOT, p) - thigh - knee, 0, 0];
	}
	// On the foot that is down; between two steps it flies a hand's breadth.
	const step = frac(phase * 2);
	const air = smooth(DOWN * 2, 1, step) * (1 - smooth(1 - 0.02, 1, step));
	const fly =
		step > DOWN * 2 ? Math.sin(((step - DOWN * 2) / (1 - DOWN * 2)) * Math.PI) * 0.035 : 0;
	pose.shift = [0, -soles(pose) + fly * (air > 0 ? 1 : 0), 0];
	return pose;
}

/** Down on the heels at the water's edge, poking about with one hand. */
export function crouch(phase: number): Pose {
	const [s, c] = [Math.sin(phase * TAU), Math.cos(phase * TAU)];
	const pose: Pose = {
		hips: [-0.42, 0.05 * s, 0],
		chest: [-0.42, 0.06 * s, 0.03],
		head: [0.3, -0.05 * s, 0.03 * c],
		upperL: [1.05, 0, -0.12],
		foreL: [0.95, -0.5, 0],
		upperR: [1.15 + 0.1 * s, 0, 0.14],
		foreR: [0.42 + 0.08 * c, 0.25 * s, 0]
	};
	for (const side of ['L', 'R'] as const) {
		const w = side === 'L' ? 1 : -1;
		pose[`thigh${side}`] = [2.3, 0.3 * w, 0];
		pose[`shin${side}`] = [-2.42, 0, 0];
		pose[`foot${side}`] = [-(2.3 - 2.42 - 0.42) - 0.42, 0, 0];
	}
	pose.shift = [0, -soles(pose), 0.12];
	return pose;
}

/** A hand into the bag, a swing, and bread flies out over the water. */
export function feed(phase: number): Pose {
	const p = frac(phase * 2);
	const dip = smooth(0.05, 0.2, p) * (1 - smooth(0.32, 0.42, p));
	const back = smooth(0.4, 0.52, p) * (1 - smooth(0.54, 0.62, p));
	const out = smooth(0.54, 0.66, p) * (1 - smooth(0.7, 0.92, p));
	const base = STANCES.find((s) => s.name === 'stand')!.at(phase);
	return {
		...base,
		chest: [-0.05 - 0.1 * out, 0.2 * back - 0.22 * out + 0.12 * dip, -0.04],
		head: [-0.14 - 0.12 * dip, 0.1 * Math.sin(phase * TAU), 0],
		upperL: [0.32, 0, -0.14],
		foreL: [1.28, -0.75, 0.05],
		upperR: [0.05 + 0.4 * dip - 0.5 * back + 1.05 * out, 0.1 * dip, 0.12],
		foreR: [0.35 + 1.25 * dip + 0.15 * back + 0.1 * out, 0.9 * dip, 0]
	};
}

/** Leaning back on a bench, one leg over the other, a book in the lap. */
export function read(phase: number): Pose {
	const breath = Math.sin(phase * TAU * 2);
	return {
		...STANCES.find((s) => s.name === 'rest')!.at(phase),
		chest: [0.05 + 0.01 * breath, 0, 0],
		head: [-0.42 + 0.02 * breath, 0.1 * Math.sin(phase * TAU), 0],
		upperL: [0.5, 0, -0.1],
		foreL: [1.35, -0.42, 0],
		upperR: [0.5, 0, 0.1],
		foreR: [1.35, 0.42, 0]
	};
}

/** A dog at the edge that wants to go in: down in front, up again, a step to the side. */
export function dogEager(phase: number): Pose {
	const a = phase * TAU;
	const bow = Math.max(Math.sin(a * 2), 0) ** 0.7;
	const side = Math.sin(a);
	return {
		shift: [0.05 * side, 0.02 * Math.max(Math.sin(a * 4), 0), -0.05 * bow],
		hips: [-0.16 * bow, 0.2 * side, 0],
		chest: [-0.12 * bow, 0.12 * side, 0],
		head: [0.24 * bow, 0.35 * Math.sin(a * 2 + 1), 0.1 * side],
		upperL: [0.62 * bow, 0, 0],
		foreL: [0.2 * bow, 0, 0],
		upperR: [0.55 * bow, 0, 0],
		foreR: [0.25 * bow, 0, 0],
		thighL: [0.12 * bow, 0, 0],
		shinL: [-0.1 * bow, 0, 0],
		thighR: [0.1 * bow, 0, 0],
		shinR: [-0.1 * bow, 0, 0],
		handL: [0.3, 0.65 * Math.sin(a * 8), 0]
	};
}

const OWN: Record<keyof typeof MOVE, (phase: number) => Pose> = {
	run,
	crouch,
	feed,
	read,
	dogEager
};

/** The people's table of poses with the shore's moves in it. */
export function shorePoses(): Float32Array {
	const out = bakePoses();
	for (const [name, at] of Object.entries(OWN)) {
		const { row, poses } = CLIPS[clip(MOVE[name as keyof typeof MOVE])]!;
		for (let k = 0; k < poses; k++)
			solve(at(k / poses)).forEach(({ elements: e }, i) => {
				for (let r = 0; r < 3; r++)
					for (let c = 0; c < 4; c++) out[((row + k) * WIDTH + i * 3 + r) * 4 + c] = e[c * 4 + r]!;
			});
	}
	return out;
}
