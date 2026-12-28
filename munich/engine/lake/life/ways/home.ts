// How a flock's loop closes: its last seconds are bent until they end where they began, and every
// place gets the height it stands at, on the ground, on the bed or on the water.
import type { Body, Ground } from './flock';
import { LOOP, PER_SAMPLE, SAMPLES, STEP } from './track';

export const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
export const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
/** Seconds in which the loop's end finds its start. */
export const HOME = 25;

/** Bends the last seconds so that the loop ends where it began. */
export function bend(body: Body, at: Float32Array): void {
	const [ex, ez] = [at[0]! - body.x, at[1]! - body.z];
	const turned = at[3]! - body.heading;
	const eh = turned - Math.round(turned / (Math.PI * 2)) * Math.PI * 2;
	const base = at[4]!;
	let gone = 0;
	for (let i = 0; i < SAMPLES; i++) {
		const k = i * PER_SAMPLE;
		const f = smooth(LOOP - HOME, LOOP, i * STEP);
		at[k]! += ex * f;
		at[k + 1]! += ez * f;
		at[k + 3]! += eh * f;
		if (i) gone += Math.max(at[k + 4]! - base - gone, 0);
		at[k + 4] = gone;
	}
}

/** On what it stands: the ground, the bed while it can wade, or the water. */
export function rest(
	at: Float32Array,
	k: number,
	{ toBank, height, level }: Ground,
	wade: number
): void {
	const [x, z] = [at[k]!, at[k + 1]!];
	const off = toBank(x, z);
	const bed = height(x, z);
	const swims = off < 0 && level - bed > wade;
	const up = at[k + 2]!;
	at[k + 2] = up + (swims || up > 0.3 ? level : bed);
	at[k + 5] = swims && up < 0.12 ? 1 : 0;
}
