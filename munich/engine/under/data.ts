// Reads what the bake found under the streets: the tracks, the platforms and the five stations.
import type { Arrays } from '../../city/pack';
import { Line } from './line';
import { type RailTimes, readTimes, type Timetable } from './lines';
import type { Floor, Hall, Mouth, Plan } from './plan';

export type TrackMeta = {
	name: string;
	system: 'u' | 's';
	/** The lines that use it, as in the timetable. */
	lines: string;
	/** Samples in the file. */
	count: number;
	stops: { station: string; at: number }[];
	/** The track whose rails and platforms it shares, until the two part. */
	along?: string;
};
export type UnderMeta = {
	tracks: TrackMeta[];
	halls: Hall[];
	plans: Plan[];
	floors: Floor[];
	/** Ways in to the stations that are not built below. */
	mouths: Mouth[];
	times: RailTimes;
};

/** Where a track runs at a station; one that shares another's rails there has that one's edges. */
export function railOf(
	ways: Pick<Ways, 'halls'>,
	{ name, along, stops }: TrackMeta,
	place: string
) {
	const rails = ways.halls.find((h) => h.place === place)?.rails;
	const own = rails?.find((r) => r.track === name);
	const lent = own ? undefined : rails?.find((r) => r.track === along);
	if (!lent) return own;
	const by = stops.find((s) => s.station === place)!.at - lent.at;
	return { ...lent, track: name, at: lent.at + by, from: lent.from + by, to: lent.to + by };
}

export type Track = TrackMeta & { line: Line };
export type Ways = Omit<UnderMeta, 'tracks'> & {
	tracks: Track[];
	/** The trains of the day, a list for every track. */
	timetables: Timetable[];
};

/** Lengths are kept in millimetres, the lean in hundred-thousandths, each as steps from the last. */
const UNITS = [1000, 1000, 1000, 100_000] as const;

export function packTrack(data: Float32Array): Int32Array {
	const out = new Int32Array(data.length);
	const last = [0, 0, 0, 0];
	for (let i = 0; i < data.length; i++) {
		const now = Math.round(data[i]! * UNITS[(i & 3) as 0]);
		out[i] = now - last[i & 3]!;
		last[i & 3] = now;
	}
	return out;
}

function unpackTrack(steps: Int32Array): Float32Array {
	const out = new Float32Array(steps.length);
	const sum = [0, 0, 0, 0];
	for (let i = 0; i < steps.length; i++) {
		sum[i & 3]! += steps[i]!;
		out[i] = sum[i & 3]! / UNITS[(i & 3) as 0];
	}
	return out;
}

export function readWays({ meta, arrays }: { meta: UnderMeta; arrays: Arrays }): Ways {
	const steps = arrays.steps as Int32Array;
	let from = 0;
	const tracks = meta.tracks.map((t): Track => {
		const own = steps.subarray(from, (from += t.count * 4));
		return { ...t, line: new Line(unpackTrack(own)) };
	});
	return { ...meta, tracks, timetables: readTimes(meta.times, arrays.calls as Uint16Array) };
}
