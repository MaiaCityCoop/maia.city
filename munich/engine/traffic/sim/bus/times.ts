// The timetable of a bus line in the seconds of the city: when each bus sets out in an hour, and
// where it is by the clock some time later.
import type { BusLine } from '../../network/buses';
import { chance } from '../kinds';

const HOUR = 3600;
/** Metres a second a bus makes where the timetable says nothing any more. */
const PACE = 7;
/** Seconds of the last minute of each hour's plan, so that not all lines start at once. */
const SPREAD = 50;

/** Seconds left on the doors of a bus for as long as it waits with open doors for its time. */
export const OPEN = 3;

export type Times = {
	/** Seconds from the first stop inside the world back to where the drawn way begins: 0 or less. */
	lead: number;
	/** Seconds from there to the end of its line. */
	lasts: number;
	/** For each hour the seconds of it at which a bus sets out. */
	hours: number[][];
	/** The same for the whole day, in seconds since midnight. */
	day: number[];
};

export function timesOf(l: BusLine, n: number): Times {
	const first = l.halts[0];
	const lead = l.inside[0] || !first ? 0 : first.after - first.at / PACE;
	const last = l.halts.at(-1);
	const lasts = (last ? last.after + (l.ends - last.at) / PACE : 0) - lead;
	const day = l.way.starts.map((m, k) => m * 60 + chance(n, k, 61) * SPREAD + lead);
	const hours = Array.from({ length: 24 }, (_, h) =>
		l.way.starts
			.map((m, k) => ({ m, s: (((day[k]! - h * HOUR) % HOUR) + HOUR) % HOUR }))
			.filter(({ m }) => Math.floor(m / 60) % 24 === h)
			.map(({ s }) => s)
			.sort((a, b) => a - b)
	);
	return { lead, lasts, hours, day };
}

/** Metres on its way some seconds after it has set out, if nothing held it up. */
export function placeAfter(l: BusLine, t: Times, age: number): number {
	const now = age + t.lead;
	const { halts } = l;
	if (!halts.length) return Math.min(age * PACE, l.ends);
	if (now <= halts[0]!.after)
		return Math.max(halts[0]!.at - (halts[0]!.after - now) * PACE, l.begins);
	for (let k = 1; k < halts.length; k++) {
		const [a, b] = [halts[k - 1]!, halts[k]!];
		if (now > b.after) continue;
		const share = (now - a.after) / Math.max(b.after - a.after, 1);
		return a.at + (b.at - a.at) * share;
	}
	const last = halts.at(-1)!;
	return Math.min(last.at + (now - last.after) * PACE, l.ends);
}

/** Whether a moment of the plan falls into the step that ends at `now`, both in seconds. */
export function due(list: readonly number[], now: number, step: number): number {
	const at = ((now % HOUR) + HOUR) % HOUR;
	let n = 0;
	for (const s of list) {
		const since = (((at - s) % HOUR) + HOUR) % HOUR;
		if (since < step) n++;
	}
	return n;
}
