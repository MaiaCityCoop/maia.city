// A train that stops more than once, or changes its direction at a platform and goes on along
// another track: its run told leg by leg. Where it is follows from the second alone.
import type { Run, Service } from '../hacker/trains/timetable';
import type { Track } from '../hacker/field/tracks';

/** From one stop to the next: metres along a track of the train's middle, then seconds it waits. */
export type Leg = {
	track: number;
	from: number;
	to: number;
	stay: number;
	/** On which side the platform lies where it ends, as the train runs: 1 left, -1 right. */
	door: 1 | -1 | 0;
};
/** How fast trains brake and pick up speed, m/s², as in the timetable of the open tracks. */
const PULL = 0.85;

/** Seconds a leg takes: it begins and ends at rest, but for the ends of the whole run. */
function takes({ from, to }: Leg, fast: number, rests: number): number {
	return Math.abs(to - from) / fast + (rests * fast) / (2 * PULL);
}
const rests = (legs: readonly Leg[], i: number) => (i ? 1 : 0) + (i < legs.length - 1 ? 1 : 0);

/** Seconds from the beginning of a run until the train leaves its stop number `n`. */
export function until(legs: readonly Leg[], fast: number, n: number): number {
	return legs
		.slice(0, n + 1)
		.reduce((sum, leg, i) => sum + takes(leg, fast, rests(legs, i)) + leg.stay, 0);
}

/** Where the train is `time` seconds after its run began. */
export function legAt(legs: readonly Leg[], fast: number, time: number): Run {
	let t = time;
	for (const [i, leg] of legs.entries()) {
		const long = takes(leg, fast, rests(legs, i));
		const way = leg.to >= leg.from ? 1 : -1;
		const own = { track: leg.track, way, door: leg.door, on: true } as const;
		if (t < long) {
			const brake = fast / PULL;
			const left = long - t;
			if (i < legs.length - 1 && left < brake)
				return { ...own, at: leg.to - (way * PULL * left * left) / 2, speed: PULL * left, open: 0 };
			const up = i ? Math.min(t, brake) : brake;
			const gone = i ? (PULL * up * up) / 2 + (t - up) * fast : t * fast;
			return { ...own, at: leg.from + way * gone, speed: PULL * up, open: 0 };
		}
		t -= long;
		if (t < leg.stay) {
			const open = Math.min(Math.max(Math.min(t - 1.5, leg.stay - 3 - t) / 1.6, 0), 1);
			return { ...own, at: leg.to, speed: 0, open };
		}
		t -= leg.stay;
	}
	return { at: 0, speed: 0, open: 0, on: false };
}

/** Metres along a track at the point of it nearest to a place. */
export function placeOn({ line, from }: Track, [x, z]: readonly [number, number]): number {
	let [best, least] = [0, Infinity];
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
		const u = Math.min(Math.max(t, 0), 1);
		const off = Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z);
		if (off < least) [best, least] = [from[i - 1]! + (from[i]! - from[i - 1]!) * u, off];
	}
	return best;
}

/** The run of a service told in legs, at a second of an hour that comes round again. */
export const legRun = (s: Service, legs: readonly Leg[], time: number): Run =>
	legAt(legs, s.fast, (((time - s.from) % s.every) + s.every) % s.every);
