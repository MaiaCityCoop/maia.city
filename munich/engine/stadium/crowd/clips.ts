// How people sit, stand and rejoice at football: every movement as a short row of poses in a table
// the graphics card reads, in the same shape as the city's own (people/motion/clips.ts). Arms were
// found by a search for the angles that bring a palm to where it has to be.
import type { Matrix4 } from 'three';
import { B, BONES, JOINT, moved, type Pose, solve, type Turn } from '../../people/motion/bones';
import { walkPose } from '../../people/motion/gait';

export type Clip = { name: string; row: number; poses: number; seconds: number; sits: boolean };
type Source = { name: string; poses: number; seconds: number; at: (phase: number) => Pose };

/** Metres of a stride on the stairs. */
export const STRIDE = 1.24;
const wave = (phase: number, times: number, shift = 0) =>
	Math.sin((phase * times + shift) * Math.PI * 2);
const ease = (t: number) => {
	const c = Math.min(Math.max(t, 0), 1);
	return c * c * (3 - 2 * c);
};
/** Rises from 0 to 1 and falls again between two moments of a round. */
const swell = (p: number, from: number, up: number, down: number, to: number) =>
	ease((p - from) / (up - from)) * (1 - ease((p - down) / (to - down)));

type Arm = readonly [upper: Turn, fore: Turn];
/** A right arm; `left` is its mirror image. */
const arm = (x: number, y: number, z: number, bend: number, turn: number): Arm => [
	[x, y, z],
	[bend, turn, 0]
];
const mix = (a: Arm, b: Arm, t: number): Arm => {
	const m = (p: Turn, q: Turn): Turn => [
		p[0] + (q[0] - p[0]) * t,
		p[1] + (q[1] - p[1]) * t,
		p[2] + (q[2] - p[2]) * t
	];
	return [m(a[0], b[0]), m(a[1], b[1])];
};
const right = ([upperR, foreR]: Arm): Pose => ({ upperR, foreR });
const left = ([u, f]: Arm): Pose => ({
	upperL: [u[0], -u[1], -u[2]],
	foreL: [f[0], -f[1], -f[2]]
});
const both = (a: Arm): Pose => ({ ...right(a), ...left(a) });

const ARM = {
	hang: arm(0.02, 0, 0.09, 0.24, -0.02),
	thigh: arm(0.3, 0.1, 0.12, 0.85, 0.32),
	knees: arm(0.72, 0.1, 0.1, 0.75, 0.5),
	folded: arm(0.41, 0.02, 0.03, 1.56, 1.17),
	under: arm(0.28, 0.15, 0.13, 1.63, 1.03),
	pocket: arm(-0.3, 0, 0.2, 0.75, 0.35),
	clapIn: arm(0.31, -0.14, 0.04, 1.36, 0.71),
	clapOut: arm(0.09, 0.11, 0.28, 1.56, 0.25),
	upIn: arm(2.85, -0.23, -0.07, 0.37, 1.23),
	upOut: arm(2.48, -0.03, 0.09, 0.62, 0.17),
	scarf: arm(2.62, 0, 0.42, 0.3, -0.08),
	head: arm(2.16, -0.02, 0.4, 1.87, 0.5),
	film: arm(0.95, 0.1, 0.25, 1.62, 0.42),
	text: arm(0.05, 0.35, 0.05, 1.63, 0.1),
	cup: arm(0.02, 0.2, 0.26, 1.5, 0.12),
	mouth: arm(1.1, -0.03, 0.25, 2.1, 0.63),
	wide: arm(2.7, -0.1, 0.42, 0.22, 0.1),
	low: arm(1.75, -0.1, 0.3, 1.35, 0.1),
	open: arm(2.42, -0.1, 0.5, 0.62, 0.05),
	beside: arm(1.9, -0.1, 0.66, 1.4, 0.1),
	point: arm(0.8, -0.05, 0.1, 0.75, 0.1),
	stickLow: arm(0.47, 0.11, 0.24, 0.79, 1.08),
	stickHigh: arm(0.75, 0.28, 0.18, 1.38, 0.24),
	drumUp: arm(0.6, 0.05, 0.42, 1.5, 0.46),
	drumDown: arm(0.35, 0.06, 0.12, 0.95, 0.3)
} as const;

/** On a shell 43 cm high, knees a little apart, feet on the floor of the row. */
const SEATED: Pose = {
	shift: [0, -0.43, 0.02],
	hips: [0.06, 0, 0],
	chest: [-0.08, 0, 0],
	thighL: [1.44, 0.16, 0],
	shinL: [-1.5, 0, 0],
	thighR: [1.44, -0.16, 0],
	shinR: [-1.42, 0, 0]
};
/** Weight on one leg, a slow sway. */
function upright(p: number): Pose {
	const s = wave(p, 1);
	return {
		shift: [0.02 + 0.014 * s, -0.012, 0],
		hips: [0, 0.03 * s, 0.03 + 0.014 * s],
		chest: [0.01, 0.03 * s, -0.035],
		thighL: [0.12, 0.08, -0.12],
		shinL: [-0.2, 0, 0],
		footL: [0.08, 0.2, 0.05],
		thighR: [0, -0.06, -0.02],
		footR: [0, -0.16, 0]
	};
}
/** Knees give a little: whoever jumps or sings bends and stretches. */
function springy(p: number, times: number): Pose {
	const down = 0.5 - 0.5 * wave(p, times, 0.25);
	const bend = 0.12 + 0.34 * down;
	return {
		shift: [0, -0.045 * down - 0.012, 0.02 * down],
		chest: [-0.05 - 0.06 * down, 0.05 * wave(p, 1), 0],
		thighL: [bend, 0.1, -0.1],
		shinL: [-bend * 2, 0, 0],
		footL: [bend, 0.12, 0],
		thighR: [bend, -0.1, 0.1],
		shinR: [-bend * 2, 0, 0],
		footR: [bend, -0.12, 0]
	};
}

const palm = (bones: Matrix4[], side: 1 | -1) =>
	moved(bones[side > 0 ? B.handR : B.handL]!, [side * 0.182, 0.79, -0.03]);
/** Puts what is held between both hands: a scarf drawn tight from palm to palm. */
function drawn(pose: Pose): Pose {
	const bones = solve(pose);
	const [r, l] = [palm(bones, 1), palm(bones, -1)];
	const turn: Turn = [0.1, 0, Math.atan2(r.y - l.y, r.x - l.x)];
	return { ...pose, hold: { at: [(r.x + l.x) / 2, (r.y + l.y) / 2, (r.z + l.z) / 2], turn } };
}
/** A stick through both fists, swung from side to side. */
function pole(p: number): Pose {
	const s = wave(p, 1);
	const pose: Pose = {
		...upright(p),
		chest: [-0.03, 0.22 * s, -0.09 * s],
		...left(ARM.stickLow),
		...right(ARM.stickHigh)
	};
	const bones = solve(pose);
	const [r, l] = [palm(bones, 1), palm(bones, -1)];
	const [lean, tip] = [Math.atan2(r.x - l.x, r.y - l.y), Math.atan2(r.z - l.z, r.y - l.y)];
	return { ...pose, hold: { at: [l.x, l.y, l.z], turn: [tip, 0, -lean] } };
}

const SEATS: Source[] = [
	{
		name: 'sit',
		poses: 16,
		seconds: 9,
		at: (p) => ({ ...SEATED, ...both(ARM.thigh), chest: [-0.06, 0.05 * wave(p, 1), 0] })
	},
	{
		// Elbows on the knees, as one sits when it gets close.
		name: 'lean',
		poses: 12,
		seconds: 7,
		at: (p) => ({
			...SEATED,
			...both(ARM.knees),
			chest: [-0.52 + 0.02 * wave(p, 1), 0.03 * wave(p, 1, 0.2), 0],
			head: [0.42, 0, 0]
		})
	},
	{
		name: 'sitFold',
		poses: 12,
		seconds: 10,
		at: (p) => ({
			...SEATED,
			...right(ARM.folded),
			...left(ARM.under),
			chest: [0.02, 0.04 * wave(p, 1), 0]
		})
	},
	{
		name: 'sitDrink',
		poses: 24,
		seconds: 14,
		at: (p) => ({
			...SEATED,
			...left(ARM.thigh),
			...right(mix(ARM.cup, ARM.mouth, swell(p, 0.1, 0.18, 0.28, 0.36))),
			head: [0.16 * swell(p, 0.12, 0.2, 0.28, 0.34), 0, 0]
		})
	},
	{
		name: 'sitPhone',
		poses: 8,
		seconds: 8,
		at: (p) => ({
			...SEATED,
			...left(ARM.thigh),
			...right(ARM.text),
			head: [-0.42 + 0.03 * wave(p, 1), 0.08, 0]
		})
	},
	{
		name: 'sitClap',
		poses: 8,
		seconds: 0.5,
		at: (p) => ({
			...SEATED,
			...both(mix(ARM.clapOut, ARM.clapIn, 0.5 + 0.5 * wave(p, 1)))
		})
	},
	{
		// A hand opens towards the pitch, elbow bent, and a word to the neighbour.
		name: 'sitPoint',
		poses: 24,
		seconds: 8,
		at: (p) => ({
			...SEATED,
			...left(ARM.thigh),
			...right(mix(ARM.thigh, ARM.point, swell(p, 0.1, 0.2, 0.5, 0.62))),
			chest: [-0.12, 0.12 * swell(p, 0.1, 0.2, 0.6, 0.8), 0]
		})
	}
];
const FEET: Source[] = [
	{
		name: 'stand',
		poses: 16,
		seconds: 9,
		at: (p) => ({ ...upright(p), ...both(ARM.hang) })
	},
	{
		name: 'folded',
		poses: 16,
		seconds: 11,
		at: (p) => ({ ...upright(p), ...right(ARM.folded), ...left(ARM.under) })
	},
	{
		name: 'pockets',
		poses: 16,
		seconds: 10,
		at: (p) => ({ ...upright(p), ...both(ARM.pocket) })
	},
	{
		name: 'drink',
		poses: 24,
		seconds: 13,
		at: (p) => ({
			...upright(p),
			...left(ARM.hang),
			...right(mix(ARM.cup, ARM.mouth, swell(p, 0.1, 0.18, 0.28, 0.36))),
			head: [0.18 * swell(p, 0.12, 0.2, 0.28, 0.34), 0, 0]
		})
	},
	{
		name: 'film',
		poses: 8,
		seconds: 6,
		at: (p) => ({ ...upright(p), ...left(ARM.hang), ...right(ARM.film), head: [0, 0.1, 0] })
	},
	{
		name: 'talk',
		poses: 24,
		seconds: 6,
		at: (p) => {
			const beat = Math.max(wave(p, 1), 0) * (0.6 + 0.4 * wave(p, 4));
			return { ...upright(p), ...left(ARM.pocket), ...right(mix(ARM.cup, ARM.clapOut, beat)) };
		}
	},
	{
		name: 'clap',
		poses: 8,
		seconds: 0.48,
		at: (p) => ({
			...upright(0.1),
			...both(mix(ARM.clapOut, ARM.clapIn, 0.5 + 0.5 * wave(p, 1)))
		})
	},
	{
		// Over the head, in the curve's own time.
		name: 'clapUp',
		poses: 10,
		seconds: 1,
		at: (p) => ({
			...springy(p, 1),
			...both(mix(ARM.upOut, ARM.upIn, ease(0.5 + 0.7 * wave(p, 2)))),
			head: [0.12, 0, 0]
		})
	},
	{
		// Both arms up, the head back: a goal.
		name: 'cheer',
		poses: 12,
		seconds: 0.86,
		at: (p) => ({
			...springy(p, 1),
			...right(mix(ARM.wide, ARM.low, 0.28 + 0.28 * wave(p, 1))),
			...left(mix(ARM.wide, ARM.low, 0.24 + 0.24 * wave(p, 1, 0.1))),
			head: [0.22, 0, 0]
		})
	},
	{
		name: 'scarf',
		poses: 12,
		seconds: 5,
		at: (p) =>
			drawn({
				...upright(p),
				chest: [0, 0, 0.07 * wave(p, 1)],
				...both(ARM.scarf),
				head: [0.1, 0, 0]
			})
	},
	{
		// Both arms push up in time with the song, elbows bent. Never one arm alone: a straight arm
		// with an open hand means something else in this country.
		name: 'sing',
		poses: 12,
		seconds: 1,
		at: (p) => ({
			...springy(p, 1),
			...right(mix(ARM.open, ARM.beside, 0.5 + 0.5 * wave(p, 1, 0.25))),
			...left(mix(ARM.open, ARM.beside, 0.5 + 0.46 * wave(p, 1, 0.22))),
			head: [0.16, 0, 0]
		})
	},
	{
		name: 'aghast',
		poses: 8,
		seconds: 7,
		at: (p) => ({ ...upright(p), ...both(ARM.head), chest: [-0.05, 0.05 * wave(p, 1), 0] })
	},
	{ name: 'walk', poses: 16, seconds: STRIDE, at: (p) => walkPose(p, STRIDE) },
	{
		// Up the stairs with a full cup in either hand.
		name: 'carry',
		poses: 16,
		seconds: STRIDE,
		at: (p) => ({ ...walkPose(p, STRIDE), ...both(ARM.cup), chest: [-0.02, 0, 0] })
	},
	{
		name: 'drum',
		poses: 8,
		seconds: 1,
		at: (p) => ({
			...upright(0.1),
			...right(mix(ARM.drumDown, ARM.drumUp, ease(0.5 + 0.8 * wave(p, 2)))),
			...left(mix(ARM.drumDown, ARM.drumUp, ease(0.5 + 0.8 * wave(p, 1, 0.5))))
		})
	},
	{ name: 'pole', poses: 16, seconds: 3.4, at: pole }
];
const SOURCES = [...SEATS, ...FEET];

export const CLIPS: readonly Clip[] = (() => {
	let row = 0;
	return SOURCES.map(({ name, poses, seconds }, i) => {
		const clip = { name, row, poses, seconds, sits: i < SEATS.length };
		row += poses;
		return clip;
	});
})();
export const ROWS = CLIPS.at(-1)!.row + CLIPS.at(-1)!.poses;
export const WIDTH = BONES.length * 3;
export const clip = (name: string): number => {
	const i = CLIPS.findIndex((c) => c.name === name);
	if (i < 0) throw new Error(`nobody knows how to ${name}`);
	return i;
};
/** From here on somebody is on their feet. */
export const ON_FEET = SEATS.length;

export const poseOf = (name: string, phase: number): Matrix4[] =>
	solve(SOURCES[clip(name)]!.at(phase));
export { JOINT, moved };

/** All poses as rows of bone matrices; what nobody holds has a matrix of noughts and vanishes. */
export function bakeClips(): Float32Array {
	const out = new Float32Array(WIDTH * ROWS * 4);
	SOURCES.forEach((source, n) => {
		for (let k = 0; k < source.poses; k++) {
			const pose = source.at(k / source.poses);
			solve(pose).forEach((m, i) => {
				if (i === B.held && !pose.hold) return;
				const at = ((CLIPS[n]!.row + k) * WIDTH + i * 3) * 4;
				for (let r = 0; r < 3; r++)
					for (let c = 0; c < 4; c++) out[at + r * 4 + c] = m.elements[c * 4 + r]!;
			});
		}
	});
	return out;
}
