// What a stop says: which lines call there and where they go, when they leave, and who comes next.
// All of it is worked out from the timetable; no line, name or number is written in here.
import type { Kind, Stand } from '..';
import { live } from '../live';

export type Plate = {
	kind: Kind;
	line: string;
	/** Where its vehicles go from here, the commonest first. */
	to: string[];
	/** Departures from this stop in minutes of the day, in order. */
	times: number[];
};
/** One vehicle that comes: seconds from now. */
export type Next = { line: string; kind: Kind; to: string; in: number };

const DAY = 86_400;
/** Seconds a vehicle stands with open doors: so long it is still on the board. */
const STANDS = 20;

const byNumber = (a: Plate, b: Plate) =>
	Number(/^N/.test(a.line)) - Number(/^N/.test(b.line)) ||
	a.line.localeCompare(b.line, 'de', { numeric: true });

/** One plate for every line that can be boarded here; where a run ends nobody gets on. */
export function platesOf({ calls }: Pick<Stand, 'calls'>): Plate[] {
	type Open = Plate & { ends: Map<string, number> };
	const lines = new Map<string, Open>();
	for (const { way, halt } of calls) {
		if (halt === way.halts.length - 1) continue;
		const key = `${way.kind} ${way.line}`;
		const fresh: Open = { kind: way.kind, line: way.line, to: [], times: [], ends: new Map() };
		const plate = lines.get(key) ?? fresh;
		lines.set(key, plate);
		const later = Math.round(way.halts[halt]!.after / 60);
		for (const m of way.starts) plate.times.push((m + later + 1440) % 1440);
		plate.ends.set(way.sign, (plate.ends.get(way.sign) ?? 0) + way.starts.length);
	}
	return [...lines.values()]
		.map(({ ends, times, ...plate }) => ({
			...plate,
			times: times.sort((a, b) => a - b),
			to: [...ends].sort((a, b) => b[1] - a[1]).map(([name]) => name)
		}))
		.sort(byNumber);
}

/** The minutes of every hour in which the line leaves; its day begins after its longest rest. */
export function hoursOf({ times }: Plate): { hour: number; minutes: number[] }[] {
	const all = Array.from({ length: 24 }, (_, hour) => ({
		hour,
		minutes: times.filter((m) => Math.floor(m / 60) === hour).map((m) => m % 60)
	}));
	const rest = (h: number) => {
		let n = 0;
		while (n < 24 && !all[(h + 23 - n) % 24]!.minutes.length) n++;
		return n;
	};
	const first = all.reduce((a, { hour }) => (rest(hour) > rest(a) ? hour : a), 4);
	return [...all.slice(first), ...all.slice(0, first)].filter((h) => h.minutes.length);
}

/**
 * The next departures at a moment, in seconds of the day. The traffic knows where its trams and
 * buses are; where it does not say, the timetable does.
 */
export function nextAt(stand: Stand, now: number, count: number): Next[] {
	const told = live.next?.(stand);
	const list = told ?? planned(stand, now);
	return list
		.filter((n) => n.in > -STANDS)
		.sort((a, b) => a.in - b.in)
		.slice(0, count);
}

function planned(stand: Stand, now: number): Next[] {
	return stand.calls.flatMap(({ way, halt }) => {
		if (halt === way.halts.length - 1) return [];
		const { after } = way.halts[halt]!;
		return way.starts.map((m): Next => {
			const gone = (((m * 60 + after - now + STANDS) % DAY) + DAY) % DAY;
			return { line: way.line, kind: way.kind, to: way.sign, in: gone - STANDS };
		});
	});
}
