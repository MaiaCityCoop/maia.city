// More ways to stand for a while: nobody in a street stands like the next one. Each is made once
// and once mirrored. Feet stay flat where they are; the hips slide over them, the shoulders lean
// back over the hips, and arms hang from the shoulders with a bent elbow, no two alike.
import type { Bone, Pose, Turn } from './bones';
import { planted } from './planted';

type Source = { name: string; poses: number; round: number; at: (phase: number) => Pose };
const wave = (phase: number, times: number, shift = 0) =>
	Math.sin((phase * times + shift) * Math.PI * 2);
/** Stays at one side for a while, then goes over to the other. */
const over = (phase: number, shift = 0) => {
	const s = wave(phase, 1, shift);
	return Math.sign(s) * Math.min(Math.abs(s) * 2.2, 1);
};

/** Belly ahead and shoulders behind it, the head carried forward: how one waits when tired. */
function slouch(phase: number): Pose {
	const s = wave(phase, 1);
	const pose: Pose = {
		shift: [-0.04 + 0.006 * s, -0.012, -0.022 + 0.004 * wave(phase, 2)],
		hips: [0.05, 0.05, -0.06 - 0.008 * s],
		chest: [0.035 + 0.008 * wave(phase, 3), -0.03, 0.085 + 0.01 * s],
		head: [-0.13 + 0.03 * wave(phase, 2, 0.2), 0.16 * wave(phase, 1, 0.6), -0.02],
		upperL: [0.0, 0, -0.03],
		foreL: [0.2, 0, 0.045],
		handL: [0.06, 0.12, 0],
		upperR: [-0.06, 0, 0.045],
		foreR: [0.32, 0, -0.05],
		handR: [0.1, -0.2, 0]
	};
	return planted(pose, { x: 0.012, z: 0.012, out: 0.2 }, { x: 0.03, z: -0.045, out: -0.36 });
}

/** One foot half a step ahead, as if just stopped; the weight is on the one behind. */
function halted(phase: number): Pose {
	const s = wave(phase, 1, 0.15);
	const pose: Pose = {
		shift: [0.03 + 0.006 * s, -0.022, 0.034 + 0.006 * wave(phase, 2)],
		hips: [0.01, 0.16, 0.045 + 0.006 * s],
		chest: [-0.02 + 0.008 * wave(phase, 3), -0.13 + 0.02 * s, -0.065],
		head: [-0.03 + 0.02 * wave(phase, 2), 0.2 * over(phase, 0.3), 0.02],
		upperL: [0.1, 0, -0.045],
		foreL: [0.26, 0, 0.05],
		handL: [0.04, 0.2, 0],
		upperR: [-0.04, 0, 0.035],
		foreR: [0.15, 0, -0.03],
		handR: [0.05, -0.05, 0]
	};
	return planted(pose, { x: 0.005, z: -0.13, out: 0.1 }, { x: 0.012, z: 0.075, out: -0.4 });
}

/** Feet one way, eyes another: the shoulders come round half of the way. */
function turned(phase: number): Pose {
	const s = wave(phase, 1);
	const look = 0.5 + 0.5 * over(phase, 0.1);
	const pose: Pose = {
		shift: [0.045 + 0.006 * s, -0.012, 0.006],
		hips: [0.01, 0.07 + 0.05 * look, 0.065],
		chest: [0.012 + 0.008 * wave(phase, 3), 0.05 + 0.2 * look, -0.09 - 0.01 * s],
		head: [-0.03 + 0.02 * wave(phase, 2, 0.4), 0.1 + 0.42 * look, 0.03],
		upperL: [-0.05, 0, -0.04],
		foreL: [0.34, 0, 0.06],
		handL: [0.12, 0.1, 0],
		upperR: [0.07, 0, 0.04],
		foreR: [0.17, 0, -0.045],
		handR: [0.03, -0.25, 0]
	};
	return planted(pose, { x: -0.02, z: -0.03, out: 0.42 }, { x: 0.012, z: 0.015, out: -0.1 });
}

/** The left side for the right one. */
function mirrored(pose: Pose): Pose {
	const flip = ([x, y, z]: Turn): Turn => [x, -y, -z];
	const out: Pose = {};
	for (const [bone, turn] of Object.entries(pose)) {
		if (bone === 'shift' || bone === 'hold') continue;
		const other = bone.replace(/[LR]$/, (side) => (side === 'L' ? 'R' : 'L')) as Bone;
		out[other] = flip(turn as Turn);
	}
	const [x, y, z] = pose.shift ?? [0, 0, 0];
	return { ...out, shift: [-x, y, z] };
}

const both = (name: string, poses: number, round: number, at: Source['at']): Source[] => [
	{ name, poses, round, at },
	{ name: `${name}2`, poses, round: round * 1.13, at: (phase) => mirrored(at(phase)) }
];
export const IDLE: readonly Source[] = [
	...both('slouch', 20, 11, slouch),
	...both('halted', 20, 13.5, halted),
	...both('turned', 20, 16, turned)
];
