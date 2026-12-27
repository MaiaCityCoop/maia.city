// New stations at the ends of tracks that stand already. The light of the five stations was
// computed for their very walls, which follow the rails to the millimetre: so where an old and a
// new track pass the same platforms the old samples stay, and only what lies beyond is new.
import { Line, spot, STEP } from '../../engine/under/line';
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { TRAIN } from '../../engine/under/places';
import { smoothest } from './band';
import { DEEP, type Track } from './tracks';

type Laid = Pick<Track, 'data' | 'stops'>;
/** Samples kept beyond the middle of the last platform both have: past its end, and a little. */
const PAST = Math.round(62 / STEP);
const [a, b] = [spot(), spot()];

/** The stations at which both tracks stop on the same rails. */
export function shared(one: Laid, two: Laid): string[] {
	const [first, second] = [new Line(one.data), new Line(two.data)];
	return one.stops.flatMap(({ station, at }) => {
		const there = two.stops.find((s) => s.station === station);
		if (!there) return [];
		first.read(at, a);
		second.read(there.at, b);
		return Math.hypot(a.x - b.x, a.z - b.z) < 30 && second.nearest(a.x, a.z).off < 1
			? [station]
			: [];
	});
}

/** The new track with the old one's samples where both run; and metres the old ones moved by. */
export function spliced(fresh: Track, old: Laid): { track: Track; by: number } {
	const both = shared(fresh, old);
	const n = old.data.length / 4;
	if (!both.length) return { track: fresh, by: 0 };
	const at = (t: Laid, station: string) => t.stops.find((s) => s.station === station)!.at;
	const [head, tail] = [both[0]!, both.at(-1)!];
	const same = (i: number, station: string) =>
		fresh.stops.at(i)!.station === station && old.stops.at(i)!.station === station;
	const from = same(0, head) ? 0 : Math.max(Math.round(at(old, head) / STEP) - PAST, 0);
	const to = same(-1, tail) ? n - 1 : Math.min(Math.round(at(old, tail) / STEP) + PAST, n - 1);
	const line = new Line(fresh.data);
	const beyond = (i: number, way: 1 | -1): number[][] => {
		const start = line.nearest(old.data[i * 4]!, old.data[i * 4 + 2]!).at;
		const out: number[][] = [];
		for (let s = start + way * STEP; s >= 0 && s <= line.length; s += way * STEP) {
			line.read(s, a);
			out.push([a.x, a.y, a.z, a.lean]);
		}
		return out;
	};
	const before = from ? beyond(from, -1).reverse() : [];
	const after = to < n - 1 ? beyond(to, 1) : [];
	const kept = old.data.subarray(from * 4, (to + 1) * 4);
	const data = new Float32Array([...before.flat(), ...kept, ...after.flat()]);
	const by = (before.length - from) * STEP;
	const own = new Line(data);
	const stops = fresh.stops.map(({ station, at: was }) => {
		if (both.includes(station)) return { station, at: at(old, station) + by };
		line.read(was, a);
		return { station, at: own.nearest(a.x, a.z).at };
	});
	return { track: { ...fresh, data, stops }, by };
}

/** The track with its heights solved anew from platform to platform around the places of DEEP. */
export function sunk<T extends Pick<Track, 'name' | 'system' | 'data' | 'stops'>>(
	track: T,
	ground: HeightAt
): T {
	const { data, stops, system } = track;
	const n = data.length / 4;
	const y = Float64Array.from({ length: n }, (_, i) => data[i * 4 + 1]!);
	const w = new Float64Array(n).fill(1);
	const line = new Line(data);
	const half = Math.round((TRAIN[system] / 2 + 6) / STEP);
	const pins = (DEEP[track.name] ?? []).map(({ at, depth }: { at: Pt; depth: number }) => ({
		i: Math.round(line.nearest(...at).at / STEP),
		low: ground(...at) - depth
	}));
	for (const { i } of pins) {
		const at = stops.map((s) => Math.round(s.at / STEP));
		const from = Math.max(...at.filter((s) => s < i)) + half;
		const to = Math.min(...at.filter((s) => s > i)) - half;
		w.fill(1e-7, from + 1, to);
	}
	for (const { i, low } of pins) for (const k of [i - 1, i, i + 1]) [y[k], w[k]] = [low, 1];
	const now = smoothest(y, w);
	return { ...track, data: data.map((v, i) => (i % 4 === 1 ? now[(i - 1) / 4]! : v)) };
}
