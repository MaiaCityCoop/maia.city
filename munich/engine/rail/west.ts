// The S-Bahn on the open tracks west of the main station, by the timetable: seven lines that stop
// at Hackerbrücke on their way through the tunnel, and the trains that end at the main station's
// own platforms and go back from there.
import type { Way } from '../lines';
import { along, FIELD, spot, type Track } from '../hacker/field/tracks';
import { frame } from '../hacker/plan';
import { leaves, meets, type Service, trackAt, westward } from '../hacker/trains/timetable';
import { inRush } from '../under/trains';
import { type Call, callsAt, turnsIn } from './above';

const SBAHN = { livery: 0, every: 3600, fast: 15, door: 1 } as const;
/** Where the two tracks beside the platform pass the bridge, metres along it; the map has both. */
const BESIDE = { west: 132.9, east: 119.3 } as const;
/** Metres from a buffer to the first car, and the least track a train needs to get out of sight. */
const [BUFFER, OUT] = [8, 1000];
/** Seconds a train out of the main station waits for the one it lets pass at the switch outside. */
const HOLD = 30;
/** Metres two trains need between the middles of their tracks, and how far from the bridge we look. */
const [BREADTH, LOOK] = [3.4, 400];

const near = (track: Track, step: number): [number, number][] => {
	const at = spot();
	return Array.from({ length: Math.ceil(track.long / step) }, (_, i): [number, number] => {
		along(track, i * step, at);
		return [at.x, at.z];
	}).filter(([x, z]) => Math.abs(frame(x, z)[1]) <= LOOK);
};
/** Whether trains on two tracks can pass each other near the bridge; farther out tracks join. */
function apart(a: Track, b: Track): boolean {
	const other = near(b, 5);
	return near(a, 5).every(([x, z]) =>
		other.every(([u, v], i) => {
			const [p, q] = other[i + 1] ?? [u, v];
			const [dx, dz] = [p - u, q - v];
			const t = ((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz || 1);
			const on = Math.min(Math.max(t, 0), 1);
			return Math.hypot(x - u - on * dx, z - v - on * dz) > BREADTH;
		})
	);
}

/** A train a call, on one track, each leaving its stop at the second it is told. */
function passing(tracks: readonly Track[], way: 'west' | 'east', calls: readonly Call[]) {
	const track = trackAt(tracks, BESIDE[way]);
	const own = tracks[track];
	if (!own) return [];
	const stop = { at: meets(own, -22), stay: 34 };
	return calls.map(({ line, to, hour, second }): Service => {
		const run = westward(own) === (way === 'west') ? 1 : -1;
		const units = inRush(hour) ? 3 : 2;
		const service = { ...SBAHN, track, way: run, units, stop, hour, line, to, from: 0 } as const;
		return { ...service, from: second - leaves(service, own.long) };
	});
}

/** The trains that end at a platform above the ground, on the free track nearest to it. */
function ending(tracks: readonly Track[], ways: readonly Way[], busy: ReadonlySet<number>) {
	return turnsIn(ways, FIELD).flatMap(({ x, z, turns }): Service[] => {
		let [track, least] = [-1, Infinity];
		tracks.forEach((own, i) => {
			if (own.long < OUT || busy.has(i)) return;
			const off = Math.min(...own.line.map((p) => Math.hypot(p[0] - x, p[1] - z)));
			if (off >= least || ![...busy].every((k) => apart(own, tracks[k]!))) return;
			[track, least] = [i, off];
		});
		const own = tracks[track];
		if (!own || least > 40) return [];
		const way = westward(own) ? -1 : 1;
		return turns.map(({ line, to, hour, second, stay }): Service => {
			const units = 2;
			const end = BUFFER + (units * 67.4) / 2;
			const stop = { at: way > 0 ? own.long - end : end, stay };
			const service = { ...SBAHN, track, way, units, stop, hour, line, to, turns: true } as const;
			return { ...service, from: second + HOLD + stay - leaves({ ...service, from: 0 }, own.long) };
		});
	});
}

/** Every S-Bahn train of the day in the field of tracks; `others` run on tracks of their own. */
export function sbahn(
	tracks: readonly Track[],
	ways: readonly Way[],
	others: readonly Service[]
): Service[] {
	const { east, west } = callsAt(ways, 'Hackerbrücke');
	const through = [...passing(tracks, 'west', west), ...passing(tracks, 'east', east)];
	const busy = new Set([...others, ...through].map((s) => s.track));
	return [...through, ...ending(tracks, ways, busy)];
}
