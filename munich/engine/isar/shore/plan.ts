// Where the southern Isar has its gravel. After the river was freed in 2011 it lies in broad pale
// banks before the lawns, with islands, willows, and rows of boulders the water runs over. How wide
// each bank is and where a row lies is by eye from photographs, told in metres down the river.

type Row = readonly [s: number, wide: number];
/** Metres of dry gravel before the lawns of the right bank, from the foot of the grass on. */
export const RIGHT: readonly Row[] = [
	[0, 5],
	[110, 12],
	[200, 17],
	[320, 16],
	[420, 7],
	[520, 13],
	[610, 21],
	[700, 13],
	[800, 7],
	[890, 5],
	[960, 6],
	[1040, 11],
	[1110, 17],
	[1180, 13],
	[1260, 9],
	[1340, 17],
	[1430, 22],
	[1500, 14],
	[1580, 10],
	[1660, 19],
	[1706, 13],
	[1750, 17],
	[1830, 11],
	[1890, 0],
	[2020, 0]
];
/** The left bank is steep and stony; only here and there has the river left something. */
export const LEFT: readonly Row[] = [
	[0, 3],
	[150, 1],
	[300, 5],
	[430, 1],
	[560, 5],
	[700, 1],
	[830, 4],
	[900, 0],
	[1000, 0],
	[1090, 5],
	[1200, 1],
	[1330, 5],
	[1450, 1],
	[1600, 4],
	[1720, 1],
	[1760, 0],
	[2020, 0]
];
/** Metres a lawn runs inland for each metre it rises from the gravel: one can lie on it. */
export const EASY = { right: 3.1, left: 1.6 } as const;

/** Banks of gravel out in the stream: where, how long and wide from their middle, how high. */
export type Bar = { s: number; v: number; long: number; half: number; high: number };
export const BARS: readonly Bar[] = [
	{ s: 604, v: 2, long: 34, half: 7, high: 0.75 },
	{ s: 1392, v: -6, long: 27, half: 6, high: 0.6 },
	{ s: 1692, v: 4, long: 31, half: 6.5, high: 0.8 }
];

/** Where willow scrub has taken hold on low gravel: the islands above, the old willow island all
 * round, what the river left under the Wittelsbacher- and before the Corneliusbrücke, and the
 * long strip between the two arms from the Reichenbachbrücke down. */
const SCRUB: readonly Omit<Bar, 'high'>[] = [
	...BARS,
	{ s: 958, v: 9, long: 46, half: 6 },
	{ s: 1218, v: 11, long: 52, half: 19 },
	{ s: 1262, v: 10, long: 18, half: 8 },
	{ s: 1782, v: 14, long: 78, half: 9 },
	{ s: 1882, v: 8, long: 55, half: 9 },
	{ s: 1993, v: -13, long: 32, half: 15 }
];
/** How far inside such a place one is: 1 in its middle, 0 at its edge and outside. */
export function scrubAt(s: number, v: number): number {
	let best = 0;
	for (const it of SCRUB)
		best = Math.max(best, 1 - Math.hypot((s - it.s) / it.long, (v - it.v) / it.half));
	return best;
}

/** Rows of boulders from bank to bank, with one deep gap where boats and swimmers pass. */
export type Sill = { s: number; gap: number; lean: number };
export const SILLS: readonly Sill[] = [
	{ s: 430, gap: -8, lean: 0.2 },
	{ s: 735, gap: 2, lean: -0.15 },
	{ s: 1105, gap: -12, lean: 0.18 },
	{ s: 1325, gap: 6, lean: -0.2 },
	{ s: 1545, gap: 0, lean: 0.16 },
	{ s: 1735, gap: -6, lean: 0.22 }
];

/** Where the river has dug its deep way between the gravel, metres to the right of its middle. It
 * goes past every bar and through every gap, so one can swim the whole way down. */
export const CHANNEL: readonly Row[] = [
	[0, 0],
	[110, -1],
	[200, 2],
	[300, -3],
	[430, -8],
	[490, -6],
	[545, -7],
	[604, -14],
	[680, -7],
	[735, 2],
	[820, 1],
	[890, -11],
	[980, -14],
	[1105, -12],
	[1180, -16],
	[1232, -16],
	[1275, -3],
	[1325, 6],
	[1392, 10],
	[1460, 4],
	[1545, 0],
	[1620, -8],
	[1692, -12],
	[1735, -6],
	[1792, -12],
	[1880, -12],
	[2020, -24]
];

export function rowAt(rows: readonly Row[], s: number): number {
	let i = 1;
	while (i < rows.length - 1 && rows[i]![0] < s) i++;
	const [a, b] = [rows[i - 1]!, rows[i]!];
	const t = Math.min(Math.max((s - a[0]) / (b[0] - a[0]), 0), 1);
	return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t);
}
