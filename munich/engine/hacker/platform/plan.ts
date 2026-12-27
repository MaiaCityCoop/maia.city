// The island platform of the S-Bahn under the bridge, from the map: it lies between the two
// tracks at 119 and 133 metres, its roofs and its two stairs up to the pavements of the bridge.
import { EDGE, level } from '../plan';
import { RAIL } from '../field/tracks';

/** From the top of the rails to the platform, as every S-Bahn stop has it. */
export const HIGH = 0.96;
/** Metres west and east of the bridge's middle at which it ends. */
export const ENDS = { from: -128, to: 84 } as const;
/** From the middle of a track to the edge of the platform. */
const CLEAR = 1.68;

/** The southern track bends away in the east; both edges as metres along the bridge. */
const SOUTHERN = [
	[-128, 120.9],
	[-110, 120],
	[-60, 119.6],
	[0, 119.3],
	[40, 119.0],
	[60, 119.3],
	[84, 120.5]
] as const;
export function edges(t: number): [number, number] {
	let i = 1;
	while (i < SOUTHERN.length - 1 && SOUTHERN[i]![0] < t) i++;
	const [a, b] = [SOUTHERN[i - 1]!, SOUTHERN[i]!];
	const u = Math.min(Math.max((t - a[0]) / (b[0] - a[0]), 0), 1);
	const north = t < 0 ? 132.9 + Math.min(-t / 50, 1) * 0.2 : 132.6;
	return [a[1] + (b[1] - a[1]) * u + CLEAR, north - CLEAR];
}

/** One stair: which side of the bridge, between which metres along it, and how far it runs. */
export type Stair = { side: 1 | -1; from: number; to: number; top: number; foot: number };
export const STAIRS: readonly Stair[] = [
	{ side: -1, from: 124.5, to: 127.5, top: 10, foot: 25.7 },
	{ side: 1, from: 128.1, to: 130.7, top: 10.4, foot: 25.5 }
];
/** The lift stands beside the eastern stair. */
export const LIFT = { s: 126.1, t: 11.7, half: 1.35 } as const;
/** Openings in the railing where one steps off the bridge. */
export const OPEN: readonly { side: 1 | -1; from: number; to: number }[] = [
	{ side: -1, from: 124.4, to: 127.6 },
	{ side: 1, from: 124.7, to: 130.8 }
];
export const isOpen = (s: number, side: number): boolean =>
	OPEN.some((o) => o.side === side && s > o.from && s < o.to);
/** The two roofs, as the map has them. */
export const ROOFS = [
	[-77, -28],
	[27, 63]
] as const;

const onStair = (s: number, t: number, land: number, { side, from, to, top, foot }: Stair) => {
	const far = t * side;
	if (s < from || s > to || far < EDGE - 0.2 || far > foot) return null;
	const [high, low] = [level((from + to) / 2), land + RAIL + HIGH];
	return far <= top ? high : high + ((low - high) * (far - top)) / (foot - top);
};

export const PLATFORM = {
	floor(s: number, t: number, land: number): number | null {
		if (t < ENDS.from || t > ENDS.to) return null;
		const [a, b] = edges(t);
		return s > a && s < b ? land + RAIL + HIGH : null;
	},
	/** Height of the step under the feet on a stair or its landing. */
	stair(s: number, t: number, land: number): number | null {
		for (const stair of STAIRS) {
			const y = onStair(s, t, land, stair);
			if (y !== null) return y;
		}
		const { side, from, to } = OPEN[1]!;
		// The landing in front of the lift.
		return s > from && s < to && t * side > EDGE - 0.2 && t < LIFT.t - LIFT.half ? level(s) : null;
	}
};
