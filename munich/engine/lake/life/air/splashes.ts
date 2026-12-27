// Where water jumps and when: every dive, wing-beat and landing of the birds, and the fish that
// come up in between. Collected once from the flocks' tables, in order of time, so that a frame
// only has to look up what happened in the last few seconds.
import { chance } from '../../../people/random';
import { type Act, actNumber } from '../birds/acts';
import { LOOP, newHere, STEP, type Track, whereIs } from '../ways/track';

/** Seconds a ring can be seen. */
export const LIFE = 7;
/** when, x, z, how wide the body was, how much water it threw, which way it went. */
export const PER_SPLASH = 6;

export type Splashes = { at: Float32Array; count: number };

type Put = (when: number, x: number, z: number, size: number, spray: number, way: number) => void;

const here = newHere();

/** What an act does to the water: seconds after its start, size, spray, and how often again. */
const WET: Partial<
	Record<Act, readonly (readonly [after: number, size: number, spray: number])[]>
> = {
	dive: [[0.32, 0.8, 0.5]],
	dip: [[0.25, 0.4, 0.06]],
	upend: [
		[0.4, 0.7, 0.3],
		[1.6, 0.5, 0.14],
		[3, 0.5, 0.12]
	],
	flap: [
		[0.25, 0.8, 0.45],
		[0.6, 0.8, 0.6],
		[0.95, 0.8, 0.5],
		[1.4, 0.7, 0.4]
	],
	rush: [
		[0.1, 0.5, 0.4],
		[0.5, 0.5, 0.5],
		[0.9, 0.5, 0.3]
	]
};
const wetOf = Object.entries(WET).map(([act, list]) => [actNumber(act as Act), list] as const);
const RUN = actNumber('run');
const LAND = actNumber('land');

function ofTrack(track: Track, size: number, put: Put): void {
	const { from, doing } = track;
	for (let i = 0; i < from.length; i++) {
		const start = from[i]!;
		const act = doing[i]!;
		const end = from[i + 1] ?? LOOP;
		const at = (t: number) => whereIs(track, t, here);
		const list = wetOf.find(([n]) => n === act)?.[1];
		if (list && at(start + 0.1).afloat > 0.5)
			for (const [after, wide, spray] of list) {
				if (start + after > end) continue;
				at(start + after);
				put(start + after, here.x, here.z, wide * size, spray * size, here.heading);
			}
		// Slaps of the feet along the run, and the furrow where it comes down.
		if (act === RUN)
			for (let t = start + 0.6; t < end + 0.6; t += 0.18)
				if (at(t).y < WATER + 0.7) put(t, here.x, here.z, 0.5 * size, 0.6 * size, here.heading);
		if (act !== LAND) continue;
		let touched = false;
		for (let t = start; t < end; t += touched ? 0.12 : STEP / 8) {
			if (at(t).y > WATER + 0.22 || here.speed < 0.7) continue;
			const hard = Math.min(here.speed / 6, 1);
			put(
				t,
				here.x,
				here.z,
				(touched ? 0.8 : 1.4) * size,
				(touched ? 0.9 : 1.6) * hard * size,
				here.heading
			);
			touched = true;
		}
	}
}
let WATER = 0;

/** All of one loop, sorted. `fish` rise at random places that `isWater` allows. */
export function collect(
	birds: readonly { track: Track; long: number }[],
	level: number,
	fish: { count: number; at: (a: number, b: number) => readonly [number, number] | null }
): Splashes {
	WATER = level;
	const all: number[][] = [];
	const put: Put = (when, x, z, size, spray, way) =>
		all.push([when % LOOP, x, z, size, spray, way]);
	for (const { track, long } of birds) ofTrack(track, long / 0.6, put);
	for (let i = 0; i < fish.count; i++) {
		const spot = fish.at(chance(i, 71), chance(i, 72));
		if (!spot) continue;
		const jump = chance(i, 74) > 0.94;
		put(chance(i, 73) * LOOP, spot[0], spot[1], jump ? 0.8 : 0.3, jump ? 0.5 : 0, 0);
	}
	all.sort((a, b) => a[0]! - b[0]!);
	return { at: Float32Array.from(all.flat()), count: all.length };
}

/** The first splash not older than LIFE; from there on they run up to now, over the loop's end. */
export function firstSince({ at, count }: Splashes, time: number): number {
	const since = time - LIFE - Math.floor((time - LIFE) / LOOP) * LOOP;
	let low = 0;
	let high = count;
	while (low < high) {
		const mid = (low + high) >> 1;
		if (at[mid * PER_SPLASH]! < since) low = mid + 1;
		else high = mid;
	}
	return low % Math.max(count, 1);
}
