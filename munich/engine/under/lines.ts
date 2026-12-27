// The lines of the U-Bahn and S-Bahn: how a sign paints them, and which train goes where at which
// second. Lines, ends, stations and seconds all come from the official timetable by way of
// bake/under/timetable.ts; the only thing told here is a line's colour.
export type LineName = string;
type Paint = { fill: number; also?: number; ink: number };

/** Colours of the network map, sRGB; U7 and U8 have two, S8 black writes in yellow. */
const PAINT: Record<LineName, Paint> = {
	U1: { fill: 0x438136, ink: 0xffffff },
	U2: { fill: 0xc40c37, ink: 0xffffff },
	U3: { fill: 0xf36e31, ink: 0xffffff },
	U4: { fill: 0x0ab38d, ink: 0xffffff },
	U5: { fill: 0xb8740e, ink: 0xffffff },
	U6: { fill: 0x006cb3, ink: 0xffffff },
	U7: { fill: 0x438136, also: 0xc40c37, ink: 0xffffff },
	U8: { fill: 0xc40c37, also: 0xf36e31, ink: 0xffffff },
	S1: { fill: 0x16bae7, ink: 0xffffff },
	S2: { fill: 0x76b82a, ink: 0xffffff },
	S3: { fill: 0x951b81, ink: 0xffffff },
	S4: { fill: 0xe30613, ink: 0xffffff },
	S5: { fill: 0x005e82, ink: 0xffffff },
	S6: { fill: 0x00975f, ink: 0xffffff },
	S7: { fill: 0x943126, ink: 0xffffff },
	S8: { fill: 0x1d1d1b, ink: 0xffcc00 },
	S20: { fill: 0xf05a73, ink: 0xffffff }
};

/** A line nobody has painted yet is grey, and its sign still tells its number. */
export const colourOf = (line: LineName): Paint => PAINT[line] ?? { fill: 0x6b7075, ink: 0xffffff };

export type Goal = { line: LineName; to: string };
/** A station of the city: its name as on its walls, its middle, and the lines that call there. */
/** A stop on a line's plan, with the other lines one can change to there. */
export type PlanStop = { name: string; change: LineName[] };
export type Station = { title: string; x: number; z: number; u: LineName[]; s: LineName[] };
/** What the bake knows beside the seconds: for each track, in the tracks' order. */
export type RailTimes = {
	goals: Goal[];
	/** The station at which each track's trains leave at the second the timetable gives. */
	anchors: string[];
	lines: LineName[][];
	stations: Station[];
	/** For every line the stops of its longest run, as printed over a carriage's doors. */
	plans: { line: LineName; stops: PlanStop[] }[];
};

/** One train of an hour. */
export type Slot = Goal & {
	/** Its place in the whole day's list: its name. */
	id: number;
	/** The row of its sign on the picture of all signs. */
	goal: number;
	/** Seconds into the hour at which it leaves the anchor station. */
	at: number;
	/** The first and the last of the track's stations it calls at. */
	first: number;
	last: number;
	/** It does not end at `last`, but goes on where this track does not lead. */
	parts: boolean;
};
export type Timetable = { anchor: string; hours: Slot[][] };

/** Numbers a train takes in the file: track and hour, tenths of a second, goal, its two ends. */
const WIDTH = 4;

export function readTimes({ goals, anchors }: RailTimes, calls: Uint16Array): Timetable[] {
	const out = anchors.map(
		(anchor): Timetable => ({ anchor, hours: Array.from({ length: 24 }, () => []) })
	);
	for (let id = 0; id < calls.length / WIDTH; id++) {
		const [place, at, goal, ends] = calls.subarray(id * WIDTH, (id + 1) * WIDTH) as unknown as [
			...[number, number, number, number]
		];
		out[Math.floor(place / 24)]!.hours[place % 24]!.push({
			...goals[goal]!,
			...{ id, goal, at: at / 10, first: (ends >> 4) & 15, last: ends & 15, parts: ends > 255 }
		});
	}
	return out;
}

/** The hour whose trains run. The clock may stand still: then its trains come round every hour. */
export const hourOf = (hour: number): number => Math.floor(((hour % 24) + 24) % 24);
/** Seconds after which the same trains come again. */
export const ROUND = 3600;

/** The station of the timetable nearest to a place on the map. */
export function stationAt(
	{ stations }: Pick<RailTimes, 'stations'>,
	x: number,
	z: number
): Station {
	const far = (s: Station) => Math.hypot(s.x - x, s.z - z);
	return stations.reduce((a, b) => (far(b) < far(a) ? b : a));
}
