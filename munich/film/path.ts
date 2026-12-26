// A smooth camera path through a shot's keys: Catmull-Rom between them, eased at both ends.
import type { Key, Shot } from './types';

type V3 = [number, number, number];
export type Pose = { eye: V3; look: V3; fov: number };

const FOV = 42;
const ease = (t: number) => t * t * (3 - 2 * t);

const spline = (a: number, b: number, c: number, d: number, t: number) =>
	0.5 *
	(2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);

export function poseAt(shot: Shot, seconds: number): Pose {
	const keys = shot.keys;
	const u = ease(Math.min(Math.max(seconds / shot.lasts, 0), 1)) * (keys.length - 1);
	const i = Math.min(Math.floor(u), Math.max(keys.length - 2, 0));
	const t = u - i;
	const key = (k: number): Key => keys[Math.min(Math.max(k, 0), keys.length - 1)]!;
	const mix = (pick: (k: Key) => V3): V3 =>
		[0, 1, 2].map((n) =>
			spline(pick(key(i - 1))[n]!, pick(key(i))[n]!, pick(key(i + 1))[n]!, pick(key(i + 2))[n]!, t)
		) as V3;
	const from = key(i).fov ?? FOV;
	const to = key(i + 1).fov ?? FOV;
	return { eye: mix((k) => k.eye), look: mix((k) => k.look), fov: from + (to - from) * t };
}

export const hourAt = (shot: Shot, seconds: number) => {
	const { hour, toHour } = shot.world;
	return toHour === undefined ? hour : hour + (toHour - hour) * Math.min(seconds / shot.lasts, 1);
};
