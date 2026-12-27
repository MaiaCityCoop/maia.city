// When which train is where: every service is a line of numbers, and its place at any second
// follows from them alone, so a film that jumps through the day sees what it saw before.
import { hourOf } from '../../under/lines';
import { frame } from '../plan';
import type { Track } from '../field/tracks';
import { type Leg, legRun } from '../../rail/legs';

/** What a train is painted like: engine/hacker/trains/skin.ts knows the colours. */
export type Livery = 0 | 1 | 2;
export type Service = {
	track: number;
	/** 1 runs as the track was drawn, -1 against it. */
	way: 1 | -1;
	livery: Livery;
	/** Units of four cars coupled together. */
	units: 1 | 2 | 3;
	/** Seconds between two runs, and when the first begins. */
	every: number;
	from: number;
	/** Metres per second on the open line. */
	fast: number;
	/** Where the middle of the train stops, metres along the track, and for how long. */
	stop?: { at: number; stay: number };
	/** On which side the platform lies, as the train runs: 1 left, -1 right. */
	door: 1 | -1 | 0;
	/** A train of the timetable: the one hour it runs in, its line and where it goes. */
	hour?: number;
	line?: string;
	to?: string;
	/** Goes back from its stop the way it came. */
	turns?: boolean;
	/** The run of a train that stops more than once, or leaves along another track than it came. */
	legs?: readonly Leg[];
};
/** `back` is a train on its way back from where it turned; the rest is told by a run in legs. */
export type Run = {
	at: number;
	speed: number;
	open: number;
	on: boolean;
	back?: boolean;
} & Partial<Pick<Service, 'track' | 'way' | 'door'>>;

export const UNIT = 67.4;
/** How fast they brake and pick up speed, m/s². */
const PULL = 0.85;
const lengthOf = (s: Service): number => s.units * UNIT;

/** Metres from entering the field to the stop, for the head of the train. */
const entering = (s: Service, long: number): number =>
	(s.way > 0 ? s.stop!.at : long - s.stop!.at) + lengthOf(s) / 2;

/** Seconds from entering at one end until the last car has left at the other. */
export function lasts(s: Service, long: number): number {
	const way = s.turns ? 2 * entering(s, long) : long + lengthOf(s);
	return way / s.fast + (s.stop ? s.fast / PULL + s.stop.stay : 0);
}

/** Metres driven and speed after `time` seconds; `stop` metres from the start it stands. */
function driven(s: Service, time: number, stop: number | null): Run {
	const { fast } = s;
	if (stop === null) return { at: time * fast, speed: fast, open: 0, on: true };
	const brake = (fast * fast) / (2 * PULL);
	const t0 = (stop - brake) / fast;
	const halt = t0 + fast / PULL;
	const { stay } = s.stop!;
	if (time < t0) return { at: time * fast, speed: fast, open: 0, on: true };
	if (time < halt) {
		const left = halt - time;
		return { at: stop - (PULL * left * left) / 2, speed: PULL * left, open: 0, on: true };
	}
	if (time < halt + stay) {
		const [a, b] = [time - halt - 1.5, halt + stay - 3 - time];
		return { at: stop, speed: 0, open: Math.min(Math.max(Math.min(a, b) / 1.6, 0), 1), on: true };
	}
	const gone = time - halt - stay;
	const up = Math.min(gone, fast / PULL);
	const far = (PULL * up * up) / 2 + (gone - up) * fast;
	const at = stop + (s.turns ? -far : far);
	return { at, speed: PULL * up, open: 0, on: true, back: s.turns };
}

/** Share of the runs that go at an hour: all of them by day, few late, none between two and four. */
export function share(hour: number): number {
	const h = ((hour % 24) + 24) % 24;
	if (h < 1) return 0.55;
	if (h < 2) return 0.3;
	if (h < 4) return 0;
	if (h < 5.5) return 0.5;
	return h < 21.5 ? 1 : 0.75;
}
const luck = (a: number, b: number): number => {
	const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
	return v - Math.floor(v);
};

const none: Run = { at: 0, speed: 0, open: 0, on: false };
/** Where the train of a service is at a second: the middle of it, metres along its track. */
export function runAt(s: Service, n: number, long: number, time: number, hour: number): Run {
	// Of the hundreds of trains of a day only those of this hour are asked further.
	if (s.hour !== undefined && s.hour !== hourOf(hour)) return none;
	if (s.legs) return legRun(s, s.legs, time);
	const half = lengthOf(s) / 2;
	const since = time - s.from;
	const k = Math.floor(since / s.every);
	const t = since - k * s.every;
	const runs = s.hour !== undefined || luck(n, k) < share(hour);
	if (t > lasts(s, long) || !runs) return none;
	const stop = s.stop ? entering(s, long) : null;
	const run = driven(s, t, stop);
	const at = run.at - half;
	return { ...run, at: s.way > 0 ? at : long - at };
}

/** The track that passes the bridge at `s` metres along it. */
export function trackAt(tracks: readonly Track[], s: number): number {
	let [best, least] = [-1, 1.6];
	tracks.forEach(({ line, long }, i) => {
		if (long < 500) return;
		for (let k = 1; k < line.length; k++) {
			const [a, b] = [frame(...line[k - 1]!), frame(...line[k]!)];
			if (a[1] * b[1] > 0 || a[1] === b[1]) continue;
			const off = Math.abs(a[0] + ((b[0] - a[0]) * a[1]) / (a[1] - b[1]) - s);
			if (off < least) [best, least] = [i, off];
		}
	});
	return best;
}
/** Metres along a track at which it passes the bridge, or a line beside it. */
export function meets({ line, from }: Track, t: number): number {
	let [best, least] = [0, Infinity];
	line.forEach((p, i) => {
		const off = Math.abs(frame(...p)[1] - t);
		if (off < least) [best, least] = [from[i]!, off];
	});
	return best;
}
export const westward = ({ line }: Track): boolean => line[line.length - 1]![0] < line[0]![0];

/** Seconds from entering the field until a train leaves its stop. */
export const leaves = (s: Service, long: number): number =>
	entering(s, long) / s.fast + s.fast / (2 * PULL) + s.stop!.stay;

/**
 * The trains no timetable of ours tells: regional and long-distance ones, assumed. Trains keep
 * right. The S-Bahn comes from engine/rail/west.ts, second by second.
 */
export function services(tracks: readonly Track[]): Service[] {
	const out: Service[] = [];
	const add = (s: number, west: boolean, more: Partial<Service>) => {
		const track = trackAt(tracks, s);
		if (track < 0) return;
		const way = westward(tracks[track]!) === west ? 1 : -1;
		out.push({
			...{ track, way, livery: 1, units: 2, every: 260, from: 0, fast: 15, door: 0 },
			...more
		});
	};
	// Regional trains are red like the S-Bahn, the long-distance ones light.
	add(94.4, true, { livery: 0, every: 310, from: -40, fast: 17 });
	add(99.2, false, { livery: 2, units: 3, every: 420, from: -52, fast: 12 });
	add(80.1, true, { livery: 1, units: 1, every: 360, from: -170, fast: 14 });
	add(65.7, false, { livery: 2, units: 2, every: 540, from: -66, fast: 11 });
	add(32.3, true, { livery: 0, units: 2, every: 470, from: -230, fast: 12 });
	add(13, false, { livery: 1, units: 1, every: 610, from: -90, fast: 10 });
	return out;
}
