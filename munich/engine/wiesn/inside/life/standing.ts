// What people do on their feet: on the benches in the evening, in the aisles, at the doors, behind
// the bar, and those who carry ten litres at once.
import type { Pose, Turn } from '../../../people/motion/bones';
import { walkPose } from '../../../people/motion/gait';
import { drinking, FOLDED, GRIP, type Key, key, momentOf, STANCE, through, wave } from './keys';
import type { Moment, V3 } from './limbs';
import { OVER } from './seated';

/** Upright, the arms hanging: palms are told as if one sat, 1.035 m from floor to shoulder. */
export const UPRIGHT = key(FOLDED, {
	...{ chest: [-0.03, 0, 0], head: [0.04, 0, 0] },
	...{ r: [0.27, 0.44, -0.08], l: [-0.27, 0.44, -0.08] },
	...{ rFace: [-1, 0, -0.1], lFace: [1, 0, -0.1] },
	...{ rElbow: [0.3, 0, 1], lElbow: [-0.3, 0, 1] }
});
/** The mug before the chest. */
const CHEST = key(UPRIGHT, {
	...{ held: 1, handle: [0.9, 0, 0.44], rFace: [-0.9, 0, -0.44] },
	...{ r: [0.2, 0.82, -0.32], rElbow: [0.7, -0.9, 0.2] },
	...{ l: [-0.24, 0.5, -0.14] },
	say: { table: 0, grip: 1 }
});

/** Swinging the glass before the chest, singing. */
export const swing = (p: number): Key =>
	key(CHEST, {
		...{ chest: [0.0, 0.08 * wave(p, 1), 0], head: [0.12, 0.1 * wave(p, 1), 0.05 * wave(p, 1)] },
		shift: [0, -0.012 - 0.012 * wave(p, 2), 0],
		r: [0.2 + 0.05 * wave(p, 1), 0.86 + 0.03 * wave(p, 2), -0.36],
		say: { sway: 1, mouth: 0.45 + 0.4 * wave(p, 4) }
	});
/** The glass over all heads. */
export const sing = (p: number): Key =>
	key(CHEST, {
		...{ chest: [0.05, 0.05 * wave(p, 1), -0.04], head: [0.24, 0, 0.04 * wave(p, 1)] },
		shift: [0, -0.014 - 0.014 * wave(p, 2), 0],
		...{ r: [0.28 + 0.05 * wave(p, 1), 1.47 + 0.03 * wave(p, 2), -0.28] },
		...{ rElbow: [0.8, -0.5, -0.4], tip: 0.06 * wave(p, 1) },
		...{ l: [-0.42, 1.1 + 0.05 * wave(p, 2), -0.3], lFace: [0.7, 0.2, -0.6] },
		say: { sway: 1, mouth: 0.55 + 0.4 * wave(p, 4) }
	});
/** Arms round both neighbours. */
export const arms = (p: number): Key =>
	key(UPRIGHT, {
		...{ chest: [0.0, 0, 0], head: [0.16, 0.14 * wave(p, 1, 0.2), 0.08 * wave(p, 1)] },
		...{
			r: [0.43, 1.07, 0.15],
			l: [-0.43, 1.07, 0.15],
			shift: [0, -0.012 - 0.012 * wave(p, 2), 0]
		},
		...{ rFace: [0.1, -0.2, -1], lFace: [-0.1, -0.2, -1] },
		...{ rElbow: [0.1, -0.6, 0.8], lElbow: [-0.1, -0.6, 0.8] },
		say: { sway: 1, mouth: 0.5 + 0.4 * wave(p, 4) }
	});
/** Clapping over the head in time. */
export const claps = (p: number): Key => {
	const open = 0.5 + 0.5 * Math.cos(p * Math.PI * 4);
	return key(UPRIGHT, {
		...{ chest: [0.06, 0, 0], head: [0.16, 0.1 * wave(p, 1), 0] },
		shift: [0, -0.02 - 0.02 * wave(p, 2, 0.25), 0],
		...{ r: [0.03 + 0.16 * open, 1.42, -0.26], l: [-0.03 - 0.16 * open, 1.42, -0.26] },
		...{ rElbow: [0.9, -0.3, -0.2], lElbow: [-0.9, -0.3, -0.2] },
		...{ rFace: [-1, 0.1, 0], lFace: [1, 0.1, 0], say: { sway: 0.4, mouth: 0.6 } }
	});
};
/** Dancing where one stands: knees, hips, both arms. */
export const dance = (p: number): Key =>
	key(UPRIGHT, {
		...{ chest: [0.02, 0.22 * wave(p, 1), 0.05 * wave(p, 1)], hips: [0, -0.2 * wave(p, 1), 0] },
		...{
			head: [0.1, 0.2 * wave(p, 1, 0.1), 0],
			shift: [0.02 * wave(p, 1), -0.03 - 0.03 * wave(p, 2), 0]
		},
		...{ r: [0.36, 1.0 + 0.24 * wave(p, 1), -0.3], l: [-0.36, 1.0 - 0.24 * wave(p, 1), -0.3] },
		...{ rElbow: [0.8, -0.8, 0.2], lElbow: [-0.8, -0.8, 0.2] },
		...{ rFace: [-0.6, 0.2, -0.7], lFace: [0.6, 0.2, -0.7], say: { sway: 0.5, mouth: 0.5 } }
	});

/** On the bench: a clink over the table and a draught. */
export function toasts(p: number): Key {
	const { bench } = STANCE;
	const near = (back: number, up = 0) =>
		key(OVER(back, up), {
			...{ chest: [-0.3, 0, 0], hips: [-0.06, 0, 0], l: [-0.3, 0.6, -0.2], lFace: [1, 0, 0] }
		});
	const start = swing(0);
	const [low, deep] = [drinking(CHEST, bench, 0.25), drinking(CHEST, bench, 1)];
	return through(
		[
			...([
				[0, start],
				[0.17, near(0.12, -0.04)],
				[0.24, near(0.06)],
				[0.275, near(0)]
			] as const),
			...([
				[0.3, near(0.035, 0.01)],
				[0.33, near(0)],
				[0.4, near(0.08)]
			] as const),
			...([
				[0.5, low],
				[0.57, deep],
				[0.74, deep],
				[0.82, low]
			] as const),
			[1, start]
		],
		p
	);
}
/** A draught, standing. */
export function draught(p: number): Key {
	const { bench } = STANCE;
	const [low, deep] = [drinking(CHEST, bench, 0.25), drinking(CHEST, bench, 1)];
	const start = swing(0);
	return through(
		[
			[0, start],
			[0.2, low],
			[0.34, deep],
			[0.62, deep],
			[0.74, low],
			[1, start]
		],
		p
	);
}
/** The whole hall: up with it. */
export const lifted = (p: number): Key => key(sing(p), { say: { sway: 0.8 } });

/** On the floor with a glass, talking to somebody. */
export const chat = (p: number): Key =>
	key(CHEST, {
		...{ chest: [-0.02, 0.1 * wave(p, 1), 0.02], head: [0.04, 0.2 * wave(p, 1, 0.2), 0.05] },
		...{ l: [-0.2 - 0.06 * wave(p, 2), 0.72 + 0.08 * wave(p, 3), -0.34], lFace: [0.4, 0.8, 0] },
		say: { mouth: 0.2 + 0.25 * wave(p, 9), sway: 0.15 }
	});
/** On the toes, a hand over the eyes: they said table forty. */
export const search = (p: number): Key =>
	key(UPRIGHT, {
		...{ chest: [0.04, 0.5 * wave(p, 1), 0], head: [0.06, 0.5 * wave(p, 1, 0.04), 0] },
		...{ r: [0.04, 1.23, -0.17], rFace: [0, -0.9, 0.3], rElbow: [1, 0.1, -0.1] },
		say: { lids: 0.2 }
	});
/** Hands folded before the belt, looking at everyone who comes. */
export const guard = (p: number): Key =>
	key(UPRIGHT, {
		...{ chest: [0.02, 0.05 * wave(p, 1), 0], head: [0.02, 0.6 * wave(p, 1), 0] },
		...{ r: [-0.03, 0.56, -0.2], l: [0.03, 0.54, -0.18], rFace: [-0.2, 0, 1], lFace: [0.2, 0, 1] },
		...{ rElbow: [0.8, 0, 0.6], lElbow: [-0.8, 0, 0.6] }
	});
/** Drawing a litre: the glass under the tap, the other hand at the lever. */
export const draw = (p: number): Key => {
	const gone = wave(p, 1) > 0.9 ? 1 : 0;
	return key(CHEST, {
		...{ chest: [-0.12, 0.08 * wave(p, 1), 0], head: [-0.12, 0.1, 0] },
		...{ r: [0.12, 0.78 - 0.04 * wave(p, 1), -0.44], tip: 0.25 },
		...{ l: [-0.12, 0.98 - 0.05 * gone, -0.42], lFace: [0.3, 0, -1] }
	});
};
/** Turning chickens, putting plates in the hatch. */
export const cook = (p: number): Key =>
	key(UPRIGHT, {
		...{ chest: [-0.14, 0.3 * wave(p, 1), 0], head: [-0.1, 0.1 * wave(p, 2), 0] },
		...{ r: [0.16 + 0.1 * wave(p, 1), 0.72, -0.42], l: [-0.16 + 0.1 * wave(p, 1), 0.7, -0.4] },
		...{ rFace: [-0.4, -0.8, 0], lFace: [0.4, -0.8, 0] }
	});

/** Metres of a stride with ten kilos in each hand; ten glasses are carried on straight arms. */
export const LADEN = 1.24;
const arms2 = (phase: number, right: V3, left: V3, chest: Turn) => {
	const pose: Pose = walkPose(phase, LADEN);
	const c = pose.chest!;
	return { ...pose, chest: [chest[0], c[1] * 0.35, c[2] * 0.6] as Turn, right, left };
};
/** Two bunches of five glasses, pressed against the chest, the back leaning against the weight. */
export function laden(p: number): Moment {
	const { right, left, ...pose } = arms2(p, [0.13, 1.12, -0.32], [-0.13, 1.12, -0.32], [0.1, 0, 0]);
	const base = momentOf(CHEST, STANCE.floor);
	return {
		...base,
		pose: { ...pose, head: [-0.06, 0.12 * Math.cos(p * Math.PI * 2), 0] },
		right: { palm: right, face: [-0.8, 0, -0.6], elbow: [0.6, -0.7, 0.6] },
		left: { palm: left, face: [0.8, 0, -0.6], elbow: [-0.6, -0.7, 0.6] },
		say: { ...base.say, grip: 0 }
	};
}
/** A tray of chickens on the shoulder, one hand under it. */
export function tray(p: number): Moment {
	const { right, left, ...pose } = arms2(p, [0.33, 1.5, -0.1], [-0.26, 0.86, -0.06], [0.03, 0, 0]);
	const base = momentOf(CHEST, STANCE.floor);
	return {
		...base,
		pose: { ...pose, head: [0, 0.1, 0.06] },
		right: { palm: right, face: [0, 1, 0], elbow: [0.6, -0.8, -0.4] },
		left: { palm: left, face: [1, 0, 0], elbow: [-0.3, 0, 1] },
		say: { ...base.say, grip: 0 }
	};
}
/** Somebody walking with their glass. */
export function stroll(p: number): Moment {
	const base = momentOf(CHEST, STANCE.floor);
	const pose = walkPose(p, LADEN);
	return {
		...base,
		pose,
		left: undefined,
		right: { palm: [0.22, 1.2, -0.32], face: [-0.9, 0, -0.44], elbow: [0.7, -0.9, 0.2] },
		mug: { palm: [0.22, 1.2, -0.32], handle: [0.9, 0, 0.44], tip: 0 }
	};
}
export { GRIP };
