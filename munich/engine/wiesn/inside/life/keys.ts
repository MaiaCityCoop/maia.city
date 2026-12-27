// The words the movements are told in: a body as a handful of points that are easy to think of, and
// a way to go from one to the next as heavy things go, slow at both ends.
import { B, moved, type Pose, solve, type Turn } from '../../../people/motion/bones';
import { type Arm, type Moment, palmAtLips, QUIET, type Say, TIPPED, type V3 } from './limbs';
import { BENCH, TABLE } from '../measure';

export type Key = {
	chest: Turn;
	head: Turn;
	/** Hips moved from where the stance has them, and turned. */
	shift: V3;
	hips: Turn;
	r: V3;
	l: V3;
	rFace: V3;
	lFace: V3;
	rElbow: V3;
	lElbow: V3;
	/** The mug: held by the right palm (1) or standing at its own place on the table (0). */
	held: number;
	handle: V3;
	tip: number;
	say: Say;
};

/** Where one's own mug stands, seen from the place on the bench: its middle, on the boards. */
export const SPOT: V3 = [0.2, TABLE.high, -0.5];
const HANDLE: V3 = [0.84, 0, 0.54];
/** The palm of the hand that takes it there. */
export const AT_SPOT: V3 = [
	SPOT[0] + HANDLE[0] * 0.066,
	SPOT[1] + 0.1,
	SPOT[2] + HANDLE[2] * 0.066
];
/** The middle of the mug where two meet over the table: height over the shoulders' own floor. */
export const MEET = { y: 1.12, z: -(BENCH.out - 0.054) } as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: V3, b: V3, t: number): V3 => [
	lerp(a[0], b[0], t),
	lerp(a[1], b[1], t),
	lerp(a[2], b[2], t)
];
export const ease = (t: number) => {
	const c = Math.min(Math.max(t, 0), 1);
	return c * c * (3 - 2 * c);
};
export const wave = (phase: number, times: number, shift = 0) =>
	Math.sin((phase * times + shift) * Math.PI * 2);
/** Rises from 0 to 1 and falls again between moments of a round. */
export const swell = (p: number, from: number, up: number, down: number, to: number) =>
	ease((p - from) / (up - from)) * (1 - ease((p - down) / (to - down)));

export function between(a: Key, b: Key, t: number): Key {
	const say = { ...a.say };
	for (const k of Object.keys(say) as (keyof Say)[]) say[k] = lerp(a.say[k], b.say[k], t);
	const three = (k: 'chest' | 'head' | 'shift' | 'hips' | 'r' | 'l' | 'handle') =>
		lerp3(a[k] as V3, b[k] as V3, t);
	return {
		...{ chest: three('chest'), head: three('head'), shift: three('shift'), hips: three('hips') },
		...{ r: three('r'), l: three('l'), handle: three('handle') },
		...{ rFace: lerp3(a.rFace, b.rFace, t), lFace: lerp3(a.lFace, b.lFace, t) },
		...{ rElbow: lerp3(a.rElbow, b.rElbow, t), lElbow: lerp3(a.lElbow, b.lElbow, t) },
		...{ held: lerp(a.held, b.held, t), tip: lerp(a.tip, b.tip, t), say }
	};
}

/** What is not told stays as it is with both forearms on the boards and the mug beside them. */
export const FOLDED: Key = {
	...{ chest: [-0.24, 0, 0], head: [0.12, 0, 0], shift: [0, 0, 0], hips: [0, 0, 0] },
	...{ r: [-0.05, 0.835, -0.45], l: [0.06, 0.805, -0.41] },
	...{ rFace: [0, -1, -0.15], lFace: [0, -1, -0.15] },
	...{ rElbow: [0.8, -0.5, 0.15], lElbow: [-0.8, -0.5, 0.15] },
	...{ held: 0, handle: HANDLE, tip: 0, say: QUIET }
};
type Some = Partial<Omit<Key, 'say'>> & { say?: Partial<Say> };
export const key = (base: Key, more: Some): Key => ({
	...base,
	...more,
	say: { ...base.say, ...more.say }
});

/** The right hand at the mug on the table. */
export const GRIP = key(FOLDED, {
	...{ chest: [-0.2, 0, 0], r: AT_SPOT, rFace: [-HANDLE[0], 0, -HANDLE[2]] },
	...{ rElbow: [0.8, -0.55, 0.3], l: [0.02, 0.805, -0.42] },
	say: { grip: 1 }
});

type Stance = {
	/** The legs, and where the hips are. */
	legs: Pose;
	/** Metres the shoulders are higher than those of somebody who sits. */
	up: number;
};
const THIGHS: Pose = {
	...{ thighL: [1.6, 0.13, 0], shinL: [-1.72, 0, 0], footL: [0.17, 0, 0] },
	...{ thighR: [1.58, -0.1, 0], shinR: [-1.4, 0, 0], footR: [-0.12, 0, 0] }
};
const LOOSE: Pose = {
	...{ thighL: [0.1, 0.06, -0.1], shinL: [-0.16, 0, 0], footL: [0.06, 0.18, 0.05] },
	...{ thighR: [0.02, -0.05, 0.06], shinR: [-0.03, 0, 0], footR: [0.01, -0.16, -0.03] }
};
export const STANCE = {
	sit: { legs: { shift: [0, -0.395, 0.03], hips: [-0.05, 0, 0], ...THIGHS }, up: 0 },
	bench: { legs: { shift: [0, BENCH.high, 0.0], hips: [0, 0, 0], ...LOOSE }, up: 0.875 },
	floor: { legs: { shift: [0, 0, 0], hips: [0, 0, 0], ...LOOSE }, up: 0.395 }
} as const satisfies Record<string, Stance>;

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Nobody sinks into what they stand on: a body whose lower sole would is lifted by as much. */
export function poseOf(k: Key, stance: Stance): Pose {
	const pose = loosePose(k, stance);
	if (!stance.up) return pose;
	const bones = solve(pose);
	const sole = (x: number, bone: number) => moved(bones[bone]!, [x, 0, 0.02]).y;
	const under = Math.min(sole(-0.1, B.footL), sole(0.1, B.footR)) - stance.legs.shift![1];
	const [x, y, z] = pose.shift!;
	return under < 0 ? { ...pose, shift: [x, y - under, z] } : pose;
}
function loosePose(k: Key, { legs }: Stance): Pose {
	return {
		...legs,
		shift: add(legs.shift!, k.shift),
		hips: add(legs.hips!, k.hips),
		chest: k.chest,
		head: k.head
	};
}
/** Palms are told as if everybody sat; whoever stands has them higher by as much as the shoulders,
 * but the table and the mug on it stay where they are. */
export function momentOf(k: Key, stance: Stance): Moment {
	const { up } = stance;
	const lifted = (p: V3, own: number): V3 => [p[0], p[1] + up * own, p[2]];
	const r = lifted(k.r, 1 - k.say.table * k.say.grip);
	return {
		pose: poseOf(k, stance),
		right: { palm: r, face: k.rFace, elbow: k.rElbow } satisfies Arm,
		left: { palm: lifted(k.l, up ? 1 : 0), face: k.lFace, elbow: k.lElbow },
		mug: {
			palm: lerp3(AT_SPOT, r, k.held),
			handle: k.handle,
			tip: k.tip
		},
		say: k.say
	};
}

/** The mug at the lips, the head back, the elbow out: worked out from where the lips are. */
export function drinking(base: Key, stance: Stance, back: number): Key {
	const k = key(base, {
		...{ chest: [0.02 + 0.05 * back, 0, 0], head: [0.14 + 0.3 * back, 0, 0] },
		...{ handle: [0.96, 0, 0.28], rFace: [-0.96, 0, -0.28], rElbow: [0.85, -0.75, 0.1] },
		...{ held: 1, tip: TIPPED * (0.55 + 0.45 * back) },
		say: { table: 0, meet: 0, drinks: back, grip: 1, mouth: 0.25, lids: 0.55 * back }
	});
	const p = palmAtLips(poseOf(k, stance), k.handle, k.tip);
	return { ...k, r: [p[0], p[1] - stance.up, p[2]] };
}

/** Goes through keys told with the share of the round at which each is reached. */
export function through(list: readonly (readonly [number, Key])[], phase: number): Key {
	let i = 1;
	while (i < list.length - 1 && phase > list[i]![0]) i++;
	const [[t0, a], [t1, b]] = [list[i - 1]!, list[i]!];
	return between(a, b, ease((phase - t0) / (t1 - t0)));
}
