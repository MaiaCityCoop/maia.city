// What stands in the stadium besides its rows: masts, roofs, the hand-worked scoreboard, fences,
// benches, the tunnel, walls, gates and huts. Places are the map's where it knows them; size of
// board and height of masts are the stadium's own pages'; everything else here is estimated and
// waits for a photograph. All in the stadium's frame, heights over the grass.
import type { Pt } from '../../../city/geo';

/** Four tube masts of 1959, 52 m high, on spots the map gives; `aim` is where the lamps look. */
export type Mast = { x: number; z: number; aim: Pt };
export const MASTS: readonly Mast[] = [
	{ x: 69.7, z: -61.8, aim: [18, 0] },
	{ x: 75.7, z: 57, aim: [18, 0] },
	{ x: -57.5, z: 60.5, aim: [-18, 0] },
	{ x: -53.7, z: -66.8, aim: [-18, 0] }
];
export const MAST = {
	high: 52,
	/** How thick the tube is at the foot and at the top, by the one photograph from the street. */
	foot: 2.24,
	top: 1.1,
	/** The frame of lamps: 148 lamps were hung on four masts in 1959, 37 on each. */
	head: { wide: 5.6, high: 7.2, rows: 7, columns: 6, lamps: 37, size: 0.56, tilt: 0.62 },
	platforms: [17, 34, 44],
	lux: 800
} as const;

/** The scoreboard over the west curve: worked by hand, a clock in its middle. */
export const BOARD = {
	s: 80.7,
	wide: 6.3,
	high: 3,
	thick: 0.35,
	/** Its lower edge over the last row's floor. */
	over: 2.4,
	clock: 1.5
} as const;
/** The names on it: the one place where they are written. */
export const TEAMS = { home: 'LÖWEN', guest: 'ROTE' } as const;
export const SHIRTS = {
	home: { shirt: 0x7fb4e2, sleeve: 0xffffff, shorts: 0xffffff, socks: 0x7fb4e2, number: 0xffffff },
	guest: { shirt: 0xc8102e, sleeve: 0xc8102e, shorts: 0xc8102e, socks: 0xc8102e, number: 0xffffff },
	keepers: [0xd7e34a, 0xe8701c],
	referee: 0x17171a
} as const;

/**
 * A roof: a slab over a stand between two distances from its front line. That both seated
 * stands are roofed to the back is known; heights, beams and columns are estimated.
 */
export type Roof = {
	stand: 'long' | 'main';
	/** Metres along the front line, and out of it. */
	from: number;
	to: number;
	front: number;
	back: number;
	/** Height of the underside at the front edge and at the back edge. */
	low: { front: number; back: number };
	thick: number;
	/** Main beams across, metres apart; how deep they are at the columns and at the tip. */
	beam: { every: number; deep: number; tip: number };
	/** Rows of columns: metres out of the front line, metres apart, thickness. */
	columns: readonly { d: number; every: number; size: number }[];
	cover: string;
};
export const ROOFS: readonly Roof[] = [
	{
		stand: 'long',
		from: -0.4,
		to: 108.3,
		front: 0.6,
		back: 22,
		low: { front: 11.4, back: 10 },
		thick: 0.25,
		beam: { every: 9, deep: 1.2, tip: 0.4 },
		columns: [{ d: 20.6, every: 9, size: 0.45 }],
		cover: 'trapezoidal sheet, light grey'
	},
	{
		stand: 'main',
		from: -0.3,
		to: 50.4,
		front: 1.2,
		back: 21.8,
		low: { front: 10.4, back: 8.8 },
		thick: 0.25,
		beam: { every: 5, deep: 0.8, tip: 0.35 },
		columns: [
			{ d: 2.1, every: 10, size: 0.2 },
			{ d: 13, every: 5, size: 0.24 }
		],
		cover: 'trapezoidal sheet, light grey'
	}
];

/** The gallery over the last row of the main stand: two cabins of the police, fourteen of the press. */
export const GALLERY = {
	cabins: 16,
	d: 13.6,
	deep: 2.6,
	y: 6.3,
	high: 2.3,
	from: 5,
	to: 45
} as const;

/** Colours as they look in daylight. */
export const COLOURS = {
	seat: 0x8f9396,
	concrete: 0xa9a69e,
	steel: 0x8c9296,
	fence: 0x9aa1a5,
	plaster: 0xd9d2bf,
	mast: 0xa3a9ac
} as const;
