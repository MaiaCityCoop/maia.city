// What people do when they are not walking: stand, talk, read their phone, take a picture, sit at
// a table. Small slow movements only; a crowd that waves its arms looks like a stage.
import { B, moved, type Pose, solve, type Turn } from './bones';

type Source = { name: string; poses: number; round: number; at: (phase: number) => Pose };
const wave = (phase: number, times: number, shift = 0) =>
	Math.sin((phase * times + shift) * Math.PI * 2);

/** Weight on one leg, the other knee loose, a slow sway. */
function stand(phase: number): Pose {
	const s = wave(phase, 1);
	return {
		shift: [0.028 + 0.012 * s, -0.012, 0.004 * wave(phase, 2)],
		hips: [0, 0.05 + 0.02 * s, 0.05 + 0.012 * s],
		chest: [0.015 + 0.01 * wave(phase, 3), 0.03 * s, -0.06],
		head: [0.02 * wave(phase, 2, 0.3), 0.22 * wave(phase, 1, 0.2) + 0.12 * wave(phase, 2), 0.02],
		thighL: [0.15, 0.06, -0.13],
		shinL: [-0.24, 0, 0],
		footL: [0.09, 0.2, 0.06],
		thighR: [0.0, -0.05, -0.075],
		footR: [0, -0.16, 0.03],
		upperL: [-0.02 + 0.02 * s, 0, -0.1],
		foreL: [0.22, 0, 0.04],
		upperR: [0.04 - 0.02 * s, 0, 0.09],
		foreR: [0.26, 0, -0.04]
	};
}

function talk(phase: number): Pose {
	const beat = Math.max(wave(phase, 1), 0) * (0.6 + 0.4 * wave(phase, 5));
	const nod = Math.max(wave(phase, 1, 0.5), 0) * wave(phase, 6);
	const base = stand(phase);
	return {
		...base,
		chest: [0.02, 0.05 * wave(phase, 2), -0.05],
		head: [0.05 * nod, 0.16 * wave(phase, 1, 0.1), 0.03 * wave(phase, 2)],
		upperR: [0.22 + 0.22 * beat, 0.1, 0.16 + 0.1 * beat],
		foreR: [1.0 + 0.45 * beat, 0.3 - 0.3 * beat, -0.1],
		handR: [0.1, 0, 0.3 * beat],
		upperL: [0.12, 0, -0.12],
		foreL: [0.55 + 0.1 * wave(phase, 3), -0.3, 0.06]
	};
}

const HIP: Turn = [1.5, 0, 0];
/** On a seat 45 cm high, the feet flat on the ground. */
function sit(phase: number): Pose {
	const s = wave(phase, 1);
	return {
		shift: [0, -0.4, 0.02],
		hips: [0.03, 0, 0],
		chest: [-0.05 + 0.02 * s, 0.06 * s, 0],
		head: [-0.02 + 0.03 * wave(phase, 3), 0.3 * wave(phase, 1, 0.3), 0.02],
		thighL: [HIP[0], 0.12, 0],
		shinL: [-1.52, 0, 0],
		thighR: [HIP[0], -0.1, 0],
		shinR: [-1.42, 0, 0],
		footR: [-0.1, 0, 0],
		upperL: [0.42, 0, -0.1],
		foreL: [0.95, -0.3, 0.1],
		upperR: [0.42, 0, 0.1],
		foreR: [0.95 + 0.1 * Math.max(wave(phase, 2), 0), 0.3, -0.1]
	};
}

/** At a table: forearms on the top, now and then a glass goes up. */
function dine(phase: number): Pose {
	const lift = Math.max(wave(phase, 1), 0) ** 3;
	const base = sit(phase);
	return {
		...base,
		chest: [-0.14 + 0.08 * lift, 0.08 * wave(phase, 1, 0.4), 0],
		upperL: [0.62, 0, -0.18],
		foreL: [1.0, -0.5, 0.1],
		upperR: [0.62 + 0.25 * lift, 0, 0.18 + 0.1 * lift],
		foreR: [1.0 + 1.0 * lift, 0.5 - 0.1 * lift, -0.1]
	};
}

/** Leaning back with one leg over the other. */
function rest(phase: number): Pose {
	return {
		...sit(phase),
		hips: [0.12, 0, 0],
		chest: [0.08 + 0.015 * wave(phase, 2), 0, 0],
		thighR: [1.62, 0.16, 0.1],
		shinR: [-1.1, 0, 0.1],
		footR: [-0.35, 0, 0]
	};
}

export const STANCES: Source[] = [
	{ name: 'stand', poses: 24, round: 9, at: stand },
	{ name: 'talk', poses: 32, round: 7.5, at: talk },
	{ name: 'sit', poses: 24, round: 11, at: sit },
	{ name: 'dine', poses: 32, round: 13, at: dine },
	{ name: 'rest', poses: 16, round: 10, at: rest }
];

const still = (pose: Pose) => () => pose;

/** An upright thing in the right palm, wherever the arm's own turns bring it. */
function inHand(pose: Pose): Pose {
	const palm = moved(solve(pose)[B.handR]!, [0.182, 0.795, -0.035]);
	return { ...pose, hold: { at: [palm.x, palm.y, palm.z], turn: [-0.06, 0, 0.05] } };
}

/** Arms that hold something while the body does something else. */
export const ARMS: Source[] = [
	{
		name: 'umbrella',
		poses: 1,
		round: 1,
		at: still(inHand({ upperR: [0.35, 0, 0.08], foreR: [1.95, 0.35, -0.05] }))
	},
	{
		name: 'phone',
		poses: 8,
		round: 5,
		at: (p) => ({ upperR: [0.12, 0, 0.1], foreR: [1.82 + 0.02 * wave(p, 1), 0, -0.38] })
	},
	{
		name: 'photo',
		poses: 8,
		round: 6,
		at: (p) => ({
			upperR: [1 + 0.03 * wave(p, 1), 0, 0.1],
			foreR: [1.6, 0.45, 0],
			upperL: [1 + 0.03 * wave(p, 1), 0, -0.1],
			foreL: [1.6, -0.45, 0]
		})
	},
	{
		name: 'push',
		poses: 1,
		round: 1,
		at: still({
			upperR: [0.42, 0, 0.05],
			foreR: [0.78, 0, -0.03],
			upperL: [0.42, 0, -0.05],
			foreL: [0.78, 0, 0.03]
		})
	},
	{
		name: 'pull',
		poses: 1,
		round: 1,
		at: still({ upperL: [-0.38, 0, -0.1], foreL: [0.16, 0, 0], handL: [0.2, 0, 0] })
	},
	{
		name: 'carry',
		poses: 1,
		round: 1,
		at: still({ upperL: [0.05, 0, -0.1], foreL: [0.12, 0, 0.02] })
	},
	{
		name: 'strap',
		poses: 1,
		round: 1,
		at: still({ upperL: [0.32, 0, -0.16], foreL: [2.15, -0.35, 0.1] })
	},
	{
		name: 'pockets',
		poses: 1,
		round: 1,
		at: still({
			upperR: [-0.3, 0, 0.2],
			foreR: [0.75, 0.35, -0.15],
			upperL: [-0.3, 0, -0.2],
			foreL: [0.75, -0.35, 0.15]
		})
	},
	{
		name: 'wheels',
		poses: 12,
		round: 1.6,
		at: (p) => ({
			upperR: [-0.15 + 0.4 * wave(p, 1), 0, 0.25],
			foreR: [0.95, 0, -0.1],
			upperL: [-0.15 + 0.4 * wave(p, 1), 0, -0.25],
			foreL: [0.95, 0, 0.1]
		})
	}
];
