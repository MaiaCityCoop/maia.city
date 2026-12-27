// How people are on a tram, a bus or a train: a hand on a pole, a look out of the window, a word to
// whoever sits beside them, up from a seat and down on one. The city's own table of poses has none
// of that, so vehicles have a table of the same shape with these in the places of what nobody does
// aboard; the shaders do not notice.
import { type DataTexture, Euler, Matrix4 } from 'three';
import { read } from '../../lake/life/folk/moves';
import { table } from '../../people/library';
import type { V3 } from '../../people/models/shape';
import { B, moved, type Pose, solve } from '../../people/motion/bones';
import { bakePoses, CLIPS, clip, HOLDS, hold, ROWS, WIDTH } from '../../people/motion/clips';
import { STANCES } from '../../people/motion/stances';
import { barIn } from './grip';

const wave = (phase: number, times: number, shift = 0) =>
	Math.sin((phase * times + shift) * Math.PI * 2);
const soft = (t: number) => {
	const c = Math.min(Math.max(t, 0), 1);
	return c * c * (3 - 2 * c);
};
const stance = (name: string) => STANCES.find((s) => s.name === name)!.at;
const onSeat = stance('sit');
const stand = stance('stand');

/** The same with the other arm. */
function both(upper: V3, fore: V3, hand: V3): Pose {
	const left = ([x, y, z]: V3): V3 => [x, -y, -z];
	return {
		...{ upperR: upper, foreR: fore, handR: hand },
		...{ upperL: left(upper), foreL: left(fore), handL: left(hand) }
	};
}
/** Radians an upper arm with a bag is off the body: seats are narrow, elbows stay at the ribs. */
const ELBOW = -0.02;
/** An arm of somebody who sits: the elbow at the ribs, the hand on the thigh. */
const UPPER: V3 = [0.12, 0, 0.04];
const FORE: V3 = [0.98, 0.42, 0];
const HAND: V3 = [0.1, 0, 0.5];
/** On a seat between a wall and a neighbour: nobody spreads their arms. */
const sit = (phase: number): Pose => ({ ...onSeat(phase), ...both(UPPER, FORE, HAND) });

/** Metres the feet of somebody who sits are ahead of the hips: there they stand up. */
export const STEP_UP = 0.4;
/** The share of a round after which somebody is up, or down. */
export const DONE = 0.88;

/** Sitting with the head to one side: 1 looks to the left. */
function aside(phase: number, side: 1 | -1, talks: boolean): Pose {
	const base = sit(phase);
	const beat = talks ? Math.max(wave(phase, 2), 0) * (0.6 + 0.4 * wave(phase, 9)) : 0;
	return {
		...base,
		chest: [-0.04, side * 0.13 + 0.03 * wave(phase, 1), 0.02 * side],
		head: [0.03 * wave(phase, 2), side * (0.5 + 0.12 * wave(phase, 1, 0.2)), 0.03 * side],
		// A hand that talks along comes up from the knee.
		upperR: [UPPER[0] + 0.45 * beat, 0, UPPER[2]],
		foreR: [FORE[0] + 0.55 * beat, FORE[1] - 0.3 * beat, 0],
		handR: [HAND[0], 0, HAND[2] * (1 - beat)]
	};
}

const mixed = (a: Pose, b: Pose, t: number): Pose => {
	const out: Record<string, unknown> = {};
	for (const key of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Pose>) {
		const [p, q] = [a[key] ?? [0, 0, 0], b[key] ?? [0, 0, 0]] as [number[], number[]];
		// An angle may come as itself less a whole turn: a leg never goes the long way round.
		const full = key === 'shift' ? Infinity : Math.PI * 2;
		const near = (gap: number) => (Math.abs(gap) > full / 2 ? gap - Math.sign(gap) * full : gap);
		out[key] = p.map((v, i) => v + near(q[i]! - v) * t);
	}
	return out as Pose;
};

/** Both soles of a pose: the middle between them. */
function soles(pose: Pose): V3 {
	const bones = solve(pose);
	const [r, l] = [
		moved(bones[B.footR]!, [0.08, 0.02, -0.04]),
		moved(bones[B.footL]!, [-0.08, 0.02, -0.04])
	];
	return [(r.x + l.x) / 2, (r.y + l.y) / 2, (r.z + l.z) / 2];
}

/**
 * From the seat onto the feet: first the head goes ahead of them, then the knees stretch. The feet
 * stay where they are, so it is the hips that are moved to fit them.
 */
export function rise(up: number): Pose {
	const at = Math.min(Math.max(up, 0), 1);
	const t = soft(at);
	const bent = Math.sin(Math.PI * Math.min(at * 1.15, 1)) ** 1.3;
	const { shift: [x, y] = [0, 0], ...on } = stand(0);
	// A centimetre off the standing body, so that neither foot has to slide.
	const last = { ...on, shift: [x + 0.008, y, -STEP_UP - 0.008] } as Pose;
	const pose = mixed(sit(0), last, t);
	pose.chest = [pose.chest![0] - 0.42 * bent, pose.chest![1], pose.chest![2]];
	pose.hips = [pose.hips![0] - 0.22 * bent, pose.hips![1], pose.hips![2]];
	const [from, to, now] = [soles(sit(0)), soles(last), soles(pose)];
	const off = (i: 0 | 1 | 2) => from[i] + (to[i] - from[i]) * t - now[i];
	const [sx, sy, sz] = pose.shift!;
	pose.shift = [sx + off(0), sy + off(1), sz + off(2)];
	return pose;
}

/** A hand round an upright pole at the height of the shoulder, over the box with the button for a
 * stop however small somebody is, and as far ahead as an arm that is hardly bent. */
export const AT_POLE = both([1.3, -0.26, -0.03], [0.99, 0, 0], [-0.69, 0, -0.1]);
/** Both hands on the far half of the wheel, the backs of them up; on the desk of a tram as well. */
const STEERS = both([1.25, -0.23, -0.26], [0.15, 1.27, 0], [-0.35, 0, -0.18]);
/** Over the bag in the lap. */
const LAP: Pose = {
	...{ upperR: [0.36, 0, ELBOW], foreR: [1.12, 0.5, -0.02] },
	...{ upperL: [0.36, 0, -ELBOW], foreL: [1.12, -0.5, 0.02] }
};
/** Over a book, held as whoever reads at the lake holds it. */
const { upperL, foreL, upperR, foreR } = read(0);
const READS = { ...sit(0), head: [-0.4, 0, 0], upperL, foreL, upperR, foreR } as Pose;

/** Metres a dog's body sinks when it lies down, and the height its legs turn at. */
const [SINKS, LEG] = [0.315, 0.44];
/** A dog on the floor: its front legs stretched out ahead of it, the hind ones under its belly. */
function lying(phase: number): Matrix4[] {
	const down = new Matrix4().makeTranslation(0, -SINKS, 0);
	const bones: Matrix4[] = Array.from({ length: WIDTH / 3 }, () => down);
	const turnAt = (y: number, z: number, x: number, turn: V3, low = 0) =>
		new Matrix4()
			.makeTranslation(x, y - SINKS - low, z)
			.multiply(new Matrix4().makeRotationFromEuler(new Euler(...turn, 'YXZ')))
			.multiply(new Matrix4().makeTranslation(0, -y, -z));
	for (const right of [false, true]) {
		const side = right ? 1 : -1;
		const front = turnAt(LEG, -0.25, side * 0.02, [1.36, side * -0.06, 0]);
		const hind = turnAt(LEG, 0.27, side * 0.05, [1.36, side * -0.1, 0]);
		bones[right ? B.upperR : B.upperL] = bones[right ? B.foreR : B.foreL] = front;
		bones[right ? B.thighR : B.thighL] = bones[right ? B.shinR : B.shinL] = hind;
	}
	const looks = 0.35 * soft(0.5 + 1.4 * wave(phase, 1)) - 0.1;
	bones[B.head] = turnAt(0.66, -0.43, 0, [-0.12 + 0.05 * wave(phase, 2), looks, 0], 0.015);
	bones[B.handL] = turnAt(0.53, 0.33, 0, [0.75, 0.25 * Math.max(wave(phase, 3), 0), 0]);
	return bones;
}

/** Movements in the places of others, by the name they are kept under. */
const OWN: Record<string, (phase: number) => Pose> = {
	sit,
	rest: (p) => aside(p, 1, false),
	dine: (p) => aside(p, -1, true),
	walk1: (p) => rise(p / 0.8),
	walk2: (p) => rise(1 - p / 0.8),
	talk: () => READS
};
const HELD: Record<string, (phase: number) => Pose> = {
	phone: (p) => ({ upperR: [0.16, 0, 0.02], foreR: [1.8 + 0.02 * wave(p, 1), 0, -0.3] }),
	strap: () => AT_POLE,
	wheels: () => STEERS,
	hip: () => LAP
};

/** What people do aboard, in the words of the city's table. */
export const DOES = {
	stand: clip('stand'),
	sit: clip('sit'),
	/** To the left, and to the right with a hand that talks along. */
	left: clip('rest'),
	right: clip('dine'),
	walk: clip('walk0'),
	rise: clip('walk1'),
	lower: clip('walk2'),
	reads: clip('talk'),
	/** On the floor, and on its feet before a door. */
	dog: clip('wait'),
	stays: clip('dogStand'),
	trots: clip('dogWalk')
} as const;
export const ARMS = {
	pole: hold('strap'),
	wheel: hold('wheels'),
	lap: hold('hip'),
	phone: hold('phone'),
	folded: hold('folded'),
	push: hold('push'),
	carry: hold('carry')
} as const;

/** Where the pole is that a hand holds, from under the feet of a body of plain size. */
export function palmAtPole(right: boolean): { x: number; y: number; z: number } {
	const pose = { ...stand(0), ...AT_POLE };
	return moved(solve(pose)[right ? B.handR : B.handL]!, barIn(right));
}

/** The city's table with all this in it. */
export function aboardPoses(): Float32Array {
	const out = bakePoses();
	const put = (at: number, bones: Matrix4[], free: boolean) => {
		const chest = bones[B.chest]!.clone().invert();
		bones.forEach((m, i) => {
			const e = (free ? chest.clone().multiply(m) : m).elements;
			for (let r = 0; r < 3; r++)
				for (let c = 0; c < 4; c++) out[(at * WIDTH + i * 3 + r) * 4 + c] = e[c * 4 + r]!;
		});
	};
	for (const { name, row, poses } of CLIPS)
		for (let k = 0; k < poses && OWN[name]; k++) put(row + k, solve(OWN[name](k / poses)), false);
	const { row, poses } = CLIPS[DOES.dog]!;
	for (let k = 0; k < poses; k++) put(row + k, lying(k / poses), false);
	for (const { name, row, poses } of HOLDS)
		for (let k = 0; k < poses && HELD[name]; k++) put(row + k, solve(HELD[name](k / poses)), true);
	return out;
}

export const aboardTable = (): DataTexture => table(aboardPoses(), WIDTH, ROWS);
