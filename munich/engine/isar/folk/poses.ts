// How one is by the river: on the back in the sun, on the belly over a book, on the ground leaning
// on both hands, or with the arms around the knees. The people's own table of poses is copied, and
// these take the rows of moves nobody here needs; running and the eager dog come from the lake.
import { B, moved, type Pose, solve } from '../../people/motion/bones';
import { CLIPS, clip, WIDTH } from '../../people/motion/clips';
import { shorePoses } from '../../lake/life/folk/moves';
import { RIDE, ride } from './ride';

/** Whose rows are used for what, by the names the people's own code knows. */
export const MOVE = {
	back: 'talk',
	belly: 'walk0',
	lean: 'dine',
	knees: 'rest',
	ride: RIDE
} as const;

const TAU = Math.PI * 2;
/** Height of the hips over the ground when somebody lies or sits on it, less their standing height. */
const DOWN = 0.95;

export function back(phase: number): Pose {
	const breath = Math.sin(phase * TAU * 2);
	return {
		shift: [0, 0.115 - DOWN, 0],
		hips: [Math.PI / 2, 0, 0],
		chest: [0.02 + 0.012 * breath, 0, 0],
		head: [-0.16, 0.25 + 0.1 * Math.sin(phase * TAU), 0],
		thighL: [-0.02, 0.1, -0.1],
		footL: [-0.5, 0.35, 0],
		thighR: [0.72, 0, 0.12],
		shinR: [-1.25, 0, 0],
		footR: [0.5, 0, 0],
		upperL: [0.02, 0, -0.42],
		foreL: [0.12, 0, 0.1],
		upperR: [0.12, 0, 0.36],
		foreR: [1.1, 0.95 + 0.02 * breath, 0]
	};
}
/** Its row was made for a stride of one second, so it moves but a little. */
export function belly(phase: number): Pose {
	const slow = Math.sin(phase * TAU);
	return {
		shift: [0, 0.13 - DOWN, 0],
		hips: [-Math.PI / 2, 0, 0],
		chest: [0.36, 0, 0],
		head: [0.12 + 0.012 * slow, 0, 0],
		thighL: [0.02, 0, -0.08],
		footL: [-1.2, 0, 0],
		thighR: [0.02, 0, 0.08],
		shinR: [-0.9 - 0.1 * slow, 0, 0],
		footR: [-0.9, 0, 0],
		upperL: [1.5, 0, -0.18],
		foreL: [1.42, -0.4, 0],
		upperR: [1.5, 0, 0.18],
		foreR: [1.42, 0.4, 0]
	};
}
export function lean(phase: number): Pose {
	const slow = Math.sin(phase * TAU);
	return {
		shift: [0, 0.125 - DOWN, 0],
		hips: [0.3, 0, 0],
		chest: [-0.04 + 0.012 * Math.sin(phase * TAU * 3), 0.05 * slow, 0],
		head: [-0.2, 0.4 * Math.sin(phase * TAU + 0.7), 0],
		thighL: [1.25, 0.1, -0.06],
		shinL: [-0.02, 0, 0],
		footL: [-0.2, 0.2, 0],
		thighR: [1.86, 0, 0.1],
		shinR: [-1.32, 0, 0],
		footR: [0.6, 0, 0],
		upperL: [-0.82, 0, -0.26],
		foreL: [0.06, 0, 0],
		handL: [-1, 0, 0],
		upperR: [-0.82, 0, 0.26],
		foreR: [0.06, 0, 0],
		handR: [-1, 0, 0]
	};
}
export function knees(phase: number): Pose {
	const slow = Math.sin(phase * TAU);
	return {
		shift: [0, 0.125 - DOWN, 0],
		hips: [-0.12, 0, 0],
		chest: [-0.3 + 0.015 * Math.sin(phase * TAU * 2), 0.04 * slow, 0],
		head: [0.24, 0.35 * slow, 0],
		thighL: [2.67, 0.05, -0.1],
		shinL: [-1.95, 0, 0],
		footL: [-0.55, 0, 0],
		thighR: [2.67, -0.05, 0.1],
		shinR: [-1.95, 0, 0],
		footR: [-0.55, 0, 0],
		upperL: [1.12, 0, -0.16],
		foreL: [0.6, -0.55, 0],
		upperR: [1.12, 0, 0.16],
		foreR: [0.6, 0.55, 0]
	};
}

export const OWN = { back, belly, lean, knees } as const;

/** Lowest point of the body in a pose, metres over the ground, and where: nobody lies in the earth. */
export function lowest(pose: Pose): { high: number; bone: string } {
	const bones = solve(pose);
	const low = { high: 9, bone: '' };
	const joints = [
		['hips', [0, 0.9, 0.09]],
		['chest', [0, 1.35, 0.1]],
		['footL', [-0.09, 0.0, 0.05]],
		['footR', [0.09, 0.0, 0.05]],
		['handL', [-0.194, 0.8, 0]],
		['handR', [0.194, 0.8, 0]]
	] as const;
	for (const [bone, at] of joints) {
		const { y } = moved(bones[B[bone]]!, at);
		if (y < low.high) Object.assign(low, { high: y, bone });
	}
	return low;
}

/** The table of poses with those of the river in it. */
export function riverPoses(): Float32Array {
	const out = shorePoses();
	for (const [name, at] of Object.entries({ ...OWN, ride })) {
		const { row, poses } = CLIPS[clip(MOVE[name as keyof typeof MOVE])]!;
		for (let k = 0; k < poses; k++)
			solve(at(k / poses)).forEach(({ elements: e }, i) => {
				for (let r = 0; r < 3; r++)
					for (let c = 0; c < 4; c++) out[((row + k) * WIDTH + i * 3 + r) * 4 + c] = e[c * 4 + r]!;
			});
	}
	return out;
}
