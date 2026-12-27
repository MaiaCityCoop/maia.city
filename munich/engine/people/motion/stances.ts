// What people do when they are not walking: stand, talk, read their phone, take a picture, sit at
// a table. Small slow movements only; a crowd that waves its arms looks like a stage.
import { B, moved, type Pose, solve, type Turn } from './bones';
import { planted } from './planted';

type Source = { name: string; poses: number; round: number; at: (phase: number) => Pose };
const wave = (phase: number, times: number, shift = 0) =>
	Math.sin((phase * times + shift) * Math.PI * 2);

/**
 * Weight on the right leg: the hip above it stands out and up, the shoulders lean back over it and
 * the other knee is loose. The body sways slowly over feet that stay where they are.
 */
function stand(phase: number): Pose {
	const s = wave(phase, 1);
	const pose: Pose = {
		shift: [0.05 + 0.008 * s, -0.013, 0.004 * wave(phase, 2)],
		hips: [0, 0.07 + 0.015 * s, 0.075 + 0.01 * s],
		chest: [0.02 + 0.008 * wave(phase, 3), -0.05 + 0.02 * s, -0.105 - 0.012 * s],
		head: [0.02 * wave(phase, 2, 0.3), 0.22 * wave(phase, 1, 0.2) + 0.12 * wave(phase, 2), 0.035],
		upperL: [0.02 + 0.015 * s, 0, -0.065],
		foreL: [0.24, 0, 0.05],
		upperR: [0.06 - 0.015 * s, 0, 0.06],
		foreR: [0.2, 0, -0.05]
	};
	return planted(pose, { x: -0.035, z: -0.05, out: 0.3 }, { x: 0.012, z: 0.02, out: -0.16 });
}

/** The same on the left leg, the right foot half a step ahead, hips turned a little away. */
function lounge(phase: number): Pose {
	const s = wave(phase, 1, 0.4);
	const pose: Pose = {
		shift: [-0.055 + 0.01 * s, -0.018, 0.012],
		hips: [0.03, -0.1 + 0.02 * s, -0.085 + 0.01 * s],
		chest: [0.035 + 0.01 * wave(phase, 3), 0.13 - 0.03 * s, 0.12 - 0.012 * s],
		head: [-0.03 + 0.02 * wave(phase, 2), 0.25 * wave(phase, 1, 0.7) - 0.05, -0.04],
		upperL: [0.0, 0, -0.06],
		foreL: [0.17, 0, 0.05],
		upperR: [0.08 + 0.02 * s, 0, 0.075],
		foreR: [0.32, 0, -0.06]
	};
	return planted(pose, { x: 0, z: 0.03, out: 0.12 }, { x: 0.05, z: -0.12, out: -0.34 });
}

/** On both legs, feet a little apart, rocking from one to the other now and then. */
function wait(phase: number): Pose {
	const s = wave(phase, 1);
	const over = Math.sign(s) * Math.min(Math.abs(s) * 1.6, 1);
	const pose: Pose = {
		shift: [0.024 * over, -0.007, -0.004 + 0.006 * wave(phase, 2)],
		hips: [0.02, 0.03 * over, 0.028 * over],
		chest: [0.01 + 0.012 * wave(phase, 3), -0.02 * over, -0.036 * over],
		head: [-0.02 + 0.03 * wave(phase, 2, 0.1), 0.3 * wave(phase, 1, 0.3), 0],
		upperL: [0.03, 0, -0.06],
		foreL: [0.2, 0, 0.05],
		upperR: [0.05, 0, 0.055],
		foreR: [0.24, 0, -0.05]
	};
	return planted(pose, { x: -0.025, z: 0, out: 0.2 }, { x: 0.03, z: -0.015, out: -0.24 });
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
		// Hands lie on the thighs.
		upperL: [0.34, 0, -0.09],
		foreL: [0.86, -0.3, 0.1],
		handL: [-0.12, 0, 0],
		upperR: [0.3, 0, 0.07],
		foreR: [0.9 + 0.03 * Math.max(wave(phase, 2), 0), 0.38, -0.1],
		handR: [-0.12, 0, 0]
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
		handL: [0, 0, 0],
		handR: [0, 0, 0],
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
		footR: [-0.35, 0, 0],
		foreL: [0.68, -0.3, 0.1],
		foreR: [0.92, 0.42, -0.1]
	};
}

export const STANCES: Source[] = [
	{ name: 'stand', poses: 24, round: 9, at: stand },
	{ name: 'talk', poses: 32, round: 7.5, at: talk },
	{ name: 'sit', poses: 24, round: 11, at: sit },
	{ name: 'dine', poses: 32, round: 13, at: dine },
	{ name: 'rest', poses: 16, round: 10, at: rest }
];

/** Other ways to stand, so that not everybody leans on the same leg. */
export const WAITING: Source[] = [
	{ name: 'lounge', poses: 24, round: 12.5, at: lounge },
	{ name: 'wait', poses: 24, round: 15, at: wait }
];

const still = (pose: Pose) => () => pose;

/** Where the hanging right hand holds a stick. */
export const PALM = [0.182, 0.795, -0.035] as const;
/** An upright thing in the right palm, wherever the arm's own turns bring it. */
function inHand(pose: Pose): Pose {
	const palm = moved(solve(pose)[B.handR]!, PALM);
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
		// Hand in hand: whichever arm it is hangs a little away from the body.
		name: 'hand',
		poses: 1,
		round: 1,
		at: still({
			upperR: [0.05, 0, 0.17],
			foreR: [0.13, 0, 0.02],
			upperL: [0.05, 0, -0.17],
			foreL: [0.13, 0, -0.02]
		})
	},
	{
		// Each hand at the strap over its own shoulder.
		name: 'strap',
		poses: 1,
		round: 1,
		at: still({
			...{ upperL: [-0.2, 0.47, -0.4], foreL: [2.38, -0.46, 0.26] },
			...{ upperR: [-0.2, -0.47, 0.4], foreR: [2.38, 0.46, -0.26] }
		})
	},
	{
		// Walking with hardly a swing: it goes with the step, whatever its length.
		name: 'calm',
		poses: 12,
		round: 1,
		at: (p) => {
			const c = Math.cos(p * Math.PI * 2);
			return {
				upperL: [-0.13 * c + 0.02, 0, -0.055],
				foreL: [0.36 - 0.06 * c, 0, 0.055],
				upperR: [0.13 * c + 0.02, 0, 0.055],
				foreR: [0.36 + 0.06 * c, 0, -0.055]
			};
		}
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
		// Folded before the chest, the right arm over the left.
		name: 'folded',
		poses: 1,
		round: 1,
		at: still({
			upperR: [0.41, 0.02, 0.03],
			foreR: [1.56, 1.17, 0],
			upperL: [0.28, -0.15, -0.13],
			foreL: [1.63, -1.03, 0.08]
		})
	},
	{
		name: 'hip',
		poses: 1,
		round: 1,
		at: still({
			upperR: [-0.85, 0.6, 0.38],
			foreR: [1.72, 0.41, 0.16],
			upperL: [-0.85, -0.6, -0.38],
			foreL: [1.72, -0.41, -0.16]
		})
	},
	{
		// One hand holds the other behind the back.
		name: 'behind',
		poses: 1,
		round: 1,
		at: still({
			upperR: [-0.26, -0.37, 0.43],
			foreR: [0.94, 1.08, -0.57],
			upperL: [-0.26, 0.37, -0.43],
			foreL: [0.94, -1.08, 0.57]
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
