// The S-Bahn above the ground: which train calls at a station outside of the tunnel at which second
// of which hour, and where it goes. Nothing is told here; all of it is read from the timetable.
import type { Box } from '../hacker/field/tracks';
import type { Way } from '../lines';
import { APART, spread } from './spread';

export type Call = {
	line: string;
	to: string;
	/** The hour it leaves in, and the second of that hour. */
	hour: number;
	second: number;
	/** Whether it runs eastwards, into the city as seen from the west. */
	east: boolean;
	/** The station it calls at next. */
	next: string;
};

/** Every train of the day at a station whose name holds these words, a list for each direction. */
export function callsAt(ways: readonly Way[], station: string): { east: Call[]; west: Call[] } {
	const all = ways
		.filter((w) => w.kind === 's')
		.flatMap((w): Call[] => {
			const k = w.halts.findIndex((h) => h.name.includes(station));
			// A train that ends here leaves for nowhere.
			if (k < 0 || k === w.halts.length - 1) return [];
			const east = w.halts[k + 1]!.x > w.halts[k]!.x;
			return w.starts.map((minute) => {
				const second = minute * 60 + w.halts[k]!.after;
				const hour = Math.floor(second / 3600) % 24;
				const next = w.halts[k + 1]!.name;
				return { line: w.line, to: w.sign, hour, second: second % 3600, east, next };
			});
		});
	const towards = (east: boolean) => {
		const own = all.filter((c) => c.east === east);
		return Array.from({ length: 24 }, (_, hour) => {
			const list = own.filter((c) => c.hour === hour).sort((a, b) => a.second - b.second);
			// One train that is divided further on stands in the file once for each of its ends.
			const once = list.filter(
				(c, i) => !list.slice(0, i).some((o) => o.line === c.line && c.second - o.second < 30)
			);
			const seconds = spread(
				once.map((c) => c.second),
				APART.s
			);
			return once.map((c, i) => ({ ...c, second: (seconds[i]! + 3600) % 3600 }));
		}).flat();
	};
	return { east: towards(true), west: towards(false) };
}

/** A train that ends its run at a platform, waits there and goes back as another. */
export type Turn = Omit<Call, 'east' | 'next'> & {
	/** Seconds from its arrival, at `second`, until it leaves. */
	stay: number;
};

/** The platforms in a box at which trains end and begin, each with its trains of the day. */
export function turnsIn(
	ways: readonly Way[],
	{ west, east, north, south }: Box
): { x: number; z: number; turns: Turn[] }[] {
	type Bare = Omit<Call, 'east' | 'next'>;
	const places: { x: number; z: number; ends: Bare[]; begins: Bare[] }[] = [];
	for (const w of ways) {
		if (w.kind !== 's') continue;
		for (const k of [0, w.halts.length - 1]) {
			const { x, z, after } = w.halts[k]!;
			if (x < west || x > east || z < north || z > south) continue;
			let place = places.find((p) => Math.hypot(p.x - x, p.z - z) < 60);
			if (!place) places.push((place = { x, z, ends: [], begins: [] }));
			for (const minute of w.starts) {
				const at = minute * 60 + after;
				const call = { line: w.line, to: w.sign, hour: Math.floor(at / 3600) % 24 };
				(k ? place.ends : place.begins).push({ ...call, second: at % 3600 });
			}
		}
	}
	return places.map(({ x, z, ends, begins }) => ({
		...{ x, z },
		// The clock may stand still and its hour come round again: a train leaves in the hour it came.
		turns: ends.flatMap(({ hour, second }): Turn[] => {
			const next = begins
				.filter((b) => b.hour === hour)
				.map((b) => ({ ...b, stay: (b.second - second + 3600) % 3600 }))
				.sort((a, b) => a.stay - b.stay)[0];
			return next ? [{ line: next.line, to: next.to, hour, second, stay: next.stay }] : [];
		})
	}));
}
