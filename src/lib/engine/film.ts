// A film is a list of shots of a world: which second of the world each shows, how fast, and where
// the camera is. Everything here is a function of the film's time, so any moment can be shown.
export type Point = [number, number, number];
export type Key = { id: string; t: number; eye: Point; look: Point; fov: number };
export type Shot = {
	id: string;
	title: string;
	seconds: number;
	from: number;
	speed: number;
	fade: number;
	keys: Key[];
};
/** What the kernel takes: eye, look, field of view, brightness. */
export type Camera = number[];
export type Moment = { shot: Shot | null; index: number; world: number; camera: Camera };

export const lengthOf = (shots: readonly Shot[]) => shots.reduce((n, s) => n + s.seconds, 0);
/** The film's second at which each shot begins. */
export const startsOf = (shots: readonly Shot[]) =>
	shots.map((_, i) => lengthOf(shots.slice(0, i)));

const soft = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where the camera is `t` seconds into a shot: softly from key to key. */
export function cameraAt(keys: readonly Key[], t: number): number[] {
	const next = keys.findIndex((k) => k.t >= t);
	const b = keys[next < 0 ? keys.length - 1 : next];
	const a = keys[next < 0 ? keys.length - 1 : Math.max(next - 1, 0)];
	const u = b.t > a.t ? soft(Math.min(Math.max((t - a.t) / (b.t - a.t), 0), 1)) : 0;
	const flat = (k: Key) => [...k.eye, ...k.look, k.fov];
	return flat(a).map((v, i) => mix(v, flat(b)[i], u));
}

/** The film at one of its seconds. */
export function momentAt(shots: readonly Shot[], second: number): Moment {
	const starts = startsOf(shots);
	const at = Math.min(Math.max(second, 0), lengthOf(shots));
	const index = Math.max(
		starts.findLastIndex((s) => s <= at),
		0
	);
	const shot = shots[index];
	if (!shot) return { shot: null, index: 0, world: 0, camera: [4, 3, 6, 0, 0, 0, 35, 1] };
	const t = at - starts[index];
	// A film opens out of black and closes into it; in between a fade is a dip.
	const near = Math.min(t, shot.seconds - t);
	const bright = shot.fade > 0 ? soft(Math.min(near / shot.fade, 1)) : 1;
	return {
		shot,
		index,
		world: shot.from + t * shot.speed,
		camera: [...cameraAt(shot.keys, t), bright]
	};
}
