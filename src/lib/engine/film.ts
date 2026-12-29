// A film is a list of shots of a world: which second of the world each shows, how fast, and where
// the camera is. Everything here is a function of the film's time, so any moment can be shown.
import type { Link } from '../../../api/shared';
import type { To } from './places';
import type { Sound } from './sound';
import { type Light, type LightClip, type LightNow, lightAt, litOver } from './light';

export type Point = [number, number, number];
export type Key = { id: string; t: number; eye: Point; look: Point; fov: number; light?: Light };
/** What one of the film's voices thinks: from a second of its shot on, or where it stands itself. */
export type Line = {
	id: string;
	at: number;
	seconds: number;
	voice: string;
	text: string;
	to?: To;
};
export type Voices = Record<string, { name: string; color: string }>;
export type Shot = {
	id: string;
	title: string;
	seconds: number;
	from: number;
	speed: number;
	fade: number;
	keys: Key[];
	lines?: Line[];
};
export type FilmData = {
	world: Link;
	shots: Shot[];
	/** Lanes of their own: each clip stands by itself or goes with something (places.ts). */
	lines?: Line[];
	sounds?: Sound[];
	lights?: LightClip[];
	voices?: Voices;
	says?: { id: string; program: Link; params: Record<string, number> }[];
};
/** What the kernel takes: eye, look, field of view, brightness. */
export type Camera = number[];
export type Moment = {
	shot: Shot | null;
	index: number;
	world: number;
	camera: Camera;
	light: LightNow;
};

export const lengthOf = (shots: readonly Shot[]) => shots.reduce((n, s) => n + s.seconds, 0);
/** The film's second at which each shot begins. */
export const startsOf = (shots: readonly Shot[]) =>
	shots.map((_, i) => lengthOf(shots.slice(0, i)));

const soft = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** How fast one number goes at key `i`: as its neighbours suggest, and still where it turns around,
 * so that it never swings past a key. At the ends of a shot it is already on its way, gently. */
function pace(keys: readonly Key[], v: readonly number[], i: number): number {
	const rise = (n: number) => (v[n + 1] - v[n]) / Math.max(keys[n + 1].t - keys[n].t, 1e-6);
	if (i === 0) return rise(0) / 2;
	if (i === keys.length - 1) return rise(i - 1) / 2;
	const [a, b] = [rise(i - 1), rise(i)];
	return a * b > 0 ? (2 * a * b) / (a + b) : 0;
}

/** Where the camera is `t` seconds into a shot: one movement through all its keys. */
export function cameraAt(keys: readonly Key[], t: number): number[] {
	const all = keys.map((k) => [...k.eye, ...k.look, k.fov]);
	const next = keys.findIndex((k) => k.t >= t);
	if (next === 0) return all[0];
	if (next < 0) return all[keys.length - 1];
	const long = keys[next].t - keys[next - 1].t;
	const u = (t - keys[next - 1].t) / long;
	return all[next].map((to, k) => {
		const v = all.map((numbers) => numbers[k]);
		const [p, q] = [pace(keys, v, next - 1) * long, pace(keys, v, next) * long];
		return mix(v[next - 1], to, soft(u)) + p * u * (1 - u) * (1 - u) - q * u * u * (1 - u);
	});
}

/** The film at one of its seconds. */
export function momentAt(
	film: Pick<FilmData, 'shots' | 'lines' | 'lights'>,
	second: number
): Moment {
	const { shots } = film;
	const starts = startsOf(shots);
	const at = Math.min(Math.max(second, 0), lengthOf(shots));
	const index = Math.max(
		starts.findLastIndex((s) => s <= at),
		0
	);
	const shot = shots[index];
	if (!shot)
		return { shot: null, index: 0, world: 0, camera: [4, 3, 6, 0, 0, 0, 35, 1], light: {} };
	const t = at - starts[index];
	// A film opens out of black and closes into it; in between a fade is a dip.
	const near = Math.min(t, shot.seconds - t);
	const bright = shot.fade > 0 ? soft(Math.min(near / shot.fade, 1)) : 1;
	return {
		shot,
		index,
		world: shot.from + t * shot.speed,
		camera: [...cameraAt(shot.keys, t), bright],
		light: { ...lightAt(shot.keys, t), ...litOver(film, at) }
	};
}
