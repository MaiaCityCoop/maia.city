// Every train of the day at one station, those that end or begin there too: where each comes from,
// where it goes on to, and how all of them share platforms and tracks without getting in the way.
import type { Halt, Way } from '../lines';

export type Visit = {
	line: string;
	to: string;
	/** The second of the day at which it leaves, or arrives where it ends. */
	second: number;
	/** The stations before and after; null where the train begins or ends. */
	comes: Halt | null;
	goes: Halt | null;
	here: Halt;
};

export function visitsAt(ways: readonly Way[], station: string): Visit[] {
	const all = ways.flatMap((w): Visit[] => {
		const k = w.halts.findIndex((h) => h.name.includes(station));
		if (w.kind !== 's' || k < 0) return [];
		const [comes, here, goes] = [w.halts[k - 1] ?? null, w.halts[k]!, w.halts[k + 1] ?? null];
		return w.starts.map((minute) => {
			const second = (minute * 60 + here.after) % 86400;
			return { line: w.line, to: w.sign, second, comes, goes, here };
		});
	});
	all.sort((a, b) => a.second - b.second);
	const same = (a: Visit, b: Visit) =>
		a.line === b.line && a.comes?.name === b.comes?.name && a.goes?.name === b.goes?.name;
	// One train that is divided further on stands in the file once for each of its ends.
	return all.filter(
		(v, i) => !all.slice(Math.max(i - 6, 0), i).some((o) => same(o, v) && v.second - o.second < 30)
	);
}

/** Something only one train can use at a time: from when, against its second, and for how long. */
export type Hold = { what: string; at: number; long: number };

/**
 * Moves trains of one hour, which comes round again, as little as they must so that no two hold
 * the same thing at once. The file counts in whole minutes; real trains wait at a signal instead.
 */
export function settled(trains: readonly { second: number; holds: readonly Hold[] }[]): number[] {
	const out = trains.map((t) => t.second);
	for (let round = 0; round < 600; round++) {
		let moved = false;
		for (let i = 0; i < trains.length; i++)
			for (let k = i + 1; k < trains.length; k++)
				for (const a of trains[i]!.holds)
					for (const b of trains[k]!.holds) {
						if (a.what !== b.what) continue;
						const apart = out[k]! + b.at + b.long / 2 - (out[i]! + a.at + a.long / 2);
						const near = ((((apart + 1800) % 3600) + 3600) % 3600) - 1800;
						const lacks = (a.long + b.long) / 2 - Math.abs(near);
						if (lacks < 0.05) continue;
						const push = ((near < 0 ? -1 : 1) * (lacks + 0.1)) / 2;
						out[i]! -= push;
						out[k]! += push;
						moved = true;
					}
		if (!moved) return out;
	}
	return out;
}
