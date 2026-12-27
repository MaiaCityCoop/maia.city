// The town's clocks. Every tower counts the quarters on a small bell and the hours on a large one,
// each a few seconds early or late in its own way, so an hour is never struck once but wanders over
// the roofs; and whoever stands far from a tower hears it later still.
//
// The towers' places are on the map. Notes, order and lateness are a guess that fits bells of such
// weight: nobody has looked them up or listened yet.
import type { Source } from './sources';
import type { Toll } from './voices/bells';

type Tone = { hz: number; long: number; louder: number };
export type Tower = {
	name: string;
	x: number;
	z: number;
	/** Metres from the square's pavement up to the bells. */
	y: number;
	/** Seconds after the true quarter, and seconds between two strokes. */
	late: number;
	gap: number;
	hour: Tone;
	quarter: Tone;
};
const tone = (hz: number, long: number, louder = 0): Tone => ({ hz, long, louder });

export const TOWERS: readonly Tower[] = [
	{
		...{ name: 'Alter Peter', x: 14, z: 96, y: 62, late: -4.2, gap: 2.5 },
		...{ hour: tone(233.1, 13, 1), quarter: tone(392, 8, -4) }
	},
	{
		...{ name: 'Frauenkirche', x: -190, z: -133, y: 66, late: 1.3, gap: 3.1 },
		...{ hour: tone(220, 16, 4), quarter: tone(329.6, 10, -2) }
	},
	{
		...{ name: 'Heilig-Geist-Kirche', x: 130, z: 150, y: 50, late: 9.6, gap: 2.2 },
		...{ hour: tone(311.1, 9, -3), quarter: tone(493.9, 6, -6) }
	},
	{
		...{ name: 'Theatinerkirche', x: 92, z: -512, y: 48, late: 15.1, gap: 2.8 },
		...{ hour: tone(261.6, 12, 0), quarter: tone(440, 7, -4) }
	},
	{
		...{ name: 'Sankt Lukas', x: 855, z: 290, y: 50, late: 6.4, gap: 2.7 },
		...{ hour: tone(207.7, 14, 1), quarter: tone(370, 8, -4) }
	},
	{
		...{ name: 'Sankt Ludwig', x: 390, z: -1340, y: 55, late: 21.7, gap: 2.4 },
		...{ hour: tone(246.9, 12, 0), quarter: tone(415.3, 8, -4) }
	}
];

/** Which hour it is at a second of the film, and how many hours go by in one of its seconds. */
export type Clock = { hour: number; at: number; pace: number };
const REAL = 1 / 3600;
/** From here on time is so quick that quarters would be a clatter. */
const QUICK = 6 * REAL;

/**
 * Reads the clock off the frames of a city. The picture's hour stands still while somebody walks
 * about in it, so the clock goes on from there by itself: at second 90 it is a minute and a half
 * past. Only where a film lets the hours fly does the clock follow the picture.
 */
export class Follow {
	private hour = Number.NaN;
	private last = 0;

	to(hour: number, time: number): Clock {
		const [gone, turned] = [time - this.last, hour - this.hour];
		this.hour = hour;
		this.last = time;
		const pace = turned / gone;
		const flies = gone > 0 && gone < 0.6 && pace > 0 && pace < 2;
		return flies ? { hour, at: time, pace } : { hour, at: 0, pace: REAL };
	}
}

/** Seconds of the film at which a tower strikes, from `from` to `to`, the quarters first. */
export function strikesOf(tower: Tower, { hour, at, pace }: Clock, from: number, to: number) {
	const out = { hour: [] as number[], quarter: [] as number[] };
	const when = (h: number) => at + (h - hour) / pace;
	const hourAt = (second: number) => hour + (second - at) * pace;
	const quick = pace > QUICK;
	const each = quick ? 1 : 0.25;
	// An hour of twelve strokes and four quarters is over after less than a minute.
	for (let q = Math.ceil((hourAt(from - 60) - 0.1) / each); q * each <= hourAt(to) + 0.1; q++) {
		// Where hours fly the towers still come one after the other, only closer.
		const begins = when(q * each) + tower.late * (quick ? 0.16 : 1);
		const part = quick ? 0 : ((q % 4) + 4) % 4;
		const quarters = quick ? 0 : part || 4;
		// No hammer falls quite when it should.
		const uneven = (i: number) => 0.035 * Math.sin(i * 2.4 + tower.x);
		for (let i = 0; i < quarters; i++) out.quarter.push(begins + i * tower.gap * 0.62 + uneven(i));
		if (part) continue;
		const strokes = quick ? 1 : ((((q * each - 1) % 12) + 12) % 12) + 1;
		const first = begins + quarters * tower.gap * 0.62 + (quick ? 0 : 1.6);
		for (let i = 0; i < strokes; i++) out.hour.push(first + i * tower.gap + uneven(i + 5));
	}
	const kept = (list: number[]) => list.filter((s) => s >= from && s <= to);
	return { hour: kept(out.hour), quarter: kept(out.quarter) };
}

/** Metres a slot's own delay can hold; what is longer goes into the bell's first number. */
const HOLDS = 250;
/** Seconds back in which a stroke may still ring. */
const RINGS = 75;

/** The bells that ring now or in the next moment, as heard from a place. */
export function ringing(
	clock: Clock,
	time: number,
	here: { x: number; y: number; z: number },
	towers: readonly Tower[] = TOWERS
): { tolls: Toll[]; sources: Source[] } {
	const [tolls, sources]: [Toll[], Source[]] = [[], []];
	towers.forEach((tower, i) => {
		const strikes = strikesOf(tower, clock, time - RINGS, time + 0.5);
		const way = [tower.x - here.x, tower.y - here.y, tower.z - here.z] as const;
		const far = Math.max(Math.hypot(...way), 1);
		for (const [n, which] of (['quarter', 'hour'] as const).entries()) {
			const list = strikes[which];
			if (!list.length) continue;
			const { hz, long, louder } = tower[which];
			const id = i * 2 + n;
			// A bell rings out: what was struck long ago needs no voice any more.
			if (time - list.at(-1)! - far / 343 > long * 4.2) continue;
			tolls.push({ id, hz, long, strikes: list });
			// The ears know nothing of it until it arrives, and forget it as it fades.
			const rung = time - far / 343 - (list.findLast((at) => at + far / 343 <= time) ?? Infinity);
			// Deep as it is, a meter shows less of it than its row says.
			const faint = rung < 0 ? 99 : 3 + (15 * rung) / long;
			sources.push({
				...{ kind: 'bell', id, x: tower.x, y: tower.y, z: tower.z, louder, faint },
				a: Math.max(far - HOLDS, 0) / 343
			});
		}
	});
	return { tolls, sources };
}
