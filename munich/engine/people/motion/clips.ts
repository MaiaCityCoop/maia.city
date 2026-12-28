// Every movement as a short table of poses. Walks are measured in metres of stride, everything
// else in seconds, and all of them end where they begin.
import { made } from '../../render/queue';
import { B, BONES, type Pose, solve } from './bones';
import { STRIDES, walkPose } from './gait';
import { IDLE } from './idle';
import { ARMS, STANCES, WAITING } from './stances';
import { dogStand, dogWalk } from './dog';

export type Clip = {
	name: string;
	/** Its first row in the table and the number of poses. */
	row: number;
	poses: number;
	/** Metres of a stride, or seconds of a round. */
	round: number;
};

type Source = { name: string; poses: number; round: number; at: (phase: number) => Pose };

const SOURCES: Source[] = [
	...STRIDES.map((stride, i) => ({
		name: `walk${i}`,
		poses: 20,
		round: stride,
		at: (p: number) => walkPose(p, stride)
	})),
	...STANCES,
	{ name: 'dogWalk', poses: 12, round: 0.8, at: dogWalk },
	{ name: 'dogStand', poses: 16, round: 4, at: dogStand },
	...WAITING,
	...IDLE
];

export const CLIPS: Clip[] = [];
let row = 0;
for (const { name, poses, round } of SOURCES) {
	CLIPS.push({ name, row, poses, round });
	row += poses;
}
/** Arms that do something of their own while the rest of the body walks, stands or sits. */
export const HOLDS: Clip[] = ARMS.map(({ name, poses, round }) => {
	const clip = { name, row, poses, round };
	row += poses;
	return clip;
});
export const ROWS = row;
export const clip = (name: string) => CLIPS.findIndex((c) => c.name === name);
/** Who stands does so on one leg or the other, or on both, each in their own way. */
export const stanceOf = (doing: string, seed: number) =>
	clip(
		doing === 'stand'
			? ['stand', 'lounge', 'wait'][Math.floor(((Math.abs(seed) * 7.31) % 1) * 3)]!
			: doing
	);
/** Whoever stands about in the street does so in more ways yet, each side as often as the other. */
const STANDING = ['stand', 'lounge', 'wait', ...IDLE.map((s) => s.name)].map(clip);
export const idleOf = (doing: string, seed: number) =>
	doing === 'stand'
		? STANDING[Math.floor(((Math.abs(seed) * 0.7548) % 1) * STANDING.length)]!
		: stanceOf(doing, seed);
export const hold = (name: string) => HOLDS.findIndex((c) => c.name === name);

/** Texels a pose takes: the upper three rows of every bone's matrix. */
export const WIDTH = BONES.length * 3;

/** The table once it is worked out, a third of a megabyte: whoever comes to a place later brings
 * people, and a frame has no fifty milliseconds for the same numbers again. */
let known: Float32Array | undefined;
export const bakePoses = (): Float32Array => (known ??= made(posing())).slice();

/** All poses as rows of bone matrices. Arms on their own are kept relative to the chest. */
export function* posing(): Generator<void, Float32Array> {
	const out = new Float32Array(WIDTH * ROWS * 4);
	const put = (at: number, pose: Pose, free: boolean) => {
		const bones = solve(pose);
		const chest = bones[B.chest]!.clone().invert();
		bones.forEach((m, i) => {
			const e = (free ? chest.clone().multiply(m) : m).elements;
			for (let r = 0; r < 3; r++)
				for (let c = 0; c < 4; c++) out[(at * WIDTH + i * 3 + r) * 4 + c] = e[c * 4 + r]!;
		});
	};
	for (const [i, s] of SOURCES.entries()) {
		for (let k = 0; k < s.poses; k++) put(CLIPS[i]!.row + k, s.at(k / s.poses), false);
		yield;
	}
	for (const [i, s] of ARMS.entries()) {
		for (let k = 0; k < s.poses; k++) put(HOLDS[i]!.row + k, s.at(k / s.poses), true);
		yield;
	}
	return out;
}
