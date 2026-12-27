// The five stands as numbers. Outlines are the open map's; how many people each one holds is the
// city's study of 2019; twelve rows in the main stand, up to thirty steps on columns in the west,
// a fence of 2.2 m and grey seats are told by the stadium's own pages. Treads, rises and the places
// of the stairs are estimated so that all of these fit together (gates/stadium.test.ts).
import type { Stand } from './rows';
import { WEST } from './west';

const EAST_WARD = Math.PI / 2;
const WEST_WARD = -Math.PI / 2;

/**
 * The covered long stand in the north, opposite the main stand; its name still says that people once
 * stood in it. Four blocks of grey shells. The fence of 2.2 m hides the pitch from rows 1 to 5, and
 * the last row just sees the near touchline: both only fit a rise of 0.3 m (gates/stadium.test.ts).
 */
export const LONG: Stand = {
	name: 'long',
	sign: 'STEHHALLE',
	edge: { from: [-50.3, -45.7], heading: EAST_WARD, pieces: [{ long: 107.9 }] },
	kind: 'seat',
	rows: 23,
	gap: 1.6,
	first: 0.7,
	tread: 0.8,
	rise: 0.3,
	cross: [],
	aisles: [13.5, 27, 40.5, 54, 67.5, 81, 94.5].map((s) => ({ s, wide: 1.2 })),
	blocks: [
		{ name: 'L', from: 0, to: 27, crowd: 'blue', holds: 1118 },
		{ name: 'M', from: 27, to: 54, crowd: 'blue', holds: 1118 },
		{ name: 'N', from: 54, to: 81, crowd: 'blue', holds: 1118 },
		{ name: 'O', from: 81, to: 107.9, crowd: 'neutral', holds: 1119 }
	],
	space: 0.494,
	deep: 21.8,
	back: { high: 2.6, thick: 0.25 },
	top: 1.6,
	low: 0.35,
	fence: 2.2,
	open: [false, true],
	entries: [
		{
			blocks: ['L', 'M', 'N', 'O'],
			gate: 'NORD',
			via: [
				[74, 0, -43],
				[60, 0, -46.5]
			],
			s: 107,
			d: 0.8
		}
	]
};

/** The new terrace in the east, a straight one although its name still says curve. */
export const EAST: Stand = {
	name: 'east',
	sign: 'OSTKURVE',
	edge: { from: [62, -38.1], heading: Math.PI, pieces: [{ long: 75.6 }] },
	kind: 'standing',
	rows: 12,
	gap: 0.9,
	first: 0.45,
	tread: 0.5,
	rise: 0.25,
	cross: [],
	aisles: [2, 19.9, 37.8, 55.7, 73.6].map((s) => ({ s, wide: 1.2 })),
	blocks: [{ name: 'P', from: 0, to: 75.6, crowd: 'red', holds: 1546 }],
	space: 0.5,
	deep: 7.4,
	back: { high: 1.1, thick: 0.06 },
	top: 0.4,
	low: 0.2,
	fence: 2.2,
	open: [true, true],
	entries: [
		{
			blocks: ['P'],
			gate: 'OST',
			via: [
				[76, 0, 2.6],
				[72, 0, 20],
				[72, 0, 39.5],
				[62.6, 0, 39.5]
			],
			s: 75.2,
			d: 0.45
		}
	]
};

/** The small terrace beside the main stand. */
export const CORNER: Stand = {
	...EAST,
	name: 'corner',
	sign: 'BLOCK Q',
	edge: { from: [60.3, 43.7], heading: WEST_WARD, pieces: [{ long: 25.3 }] },
	aisles: [2, 12.65, 23.3].map((s) => ({ s, wide: 1.2 })),
	blocks: [{ name: 'Q', from: 0, to: 25.3, crowd: 'red', holds: 500 }],
	deep: 6.9,
	top: 0,
	entries: [
		{
			blocks: ['Q'],
			gate: 'SÜD I',
			via: [
				[68, 0, 54],
				[62, 0, 44.2]
			],
			s: 0.4,
			d: 0.45
		}
	]
};

/**
 * The main stand in the south: its shape is of 1925, its roof and cabins of 1971, its inside of 2013.
 * Twelve rows over the changing rooms, behind them a gallery with sixteen cabins.
 */
export const MAIN: Stand = {
	name: 'main',
	sign: 'HAUPTTRIBÜNE',
	edge: { from: [32.6, 40.7], heading: WEST_WARD, pieces: [{ long: 50.1 }] },
	kind: 'seat',
	rows: 12,
	gap: 2.4,
	first: 1.5,
	tread: 0.85,
	rise: 0.4,
	cross: [],
	aisles: [10, 20, 30, 40].map((s) => ({ s, wide: 1 })),
	blocks: [
		{ name: 'A', from: 0, to: 10, crowd: 'red', holds: 249 },
		{ name: 'B', from: 10, to: 20, crowd: 'neutral', holds: 249 },
		{ name: 'C', from: 20, to: 30, crowd: 'neutral', holds: 249 },
		{ name: 'D', from: 30, to: 40, crowd: 'blue', holds: 249 },
		{ name: 'E', from: 40, to: 50.1, crowd: 'blue', holds: 249 }
	],
	space: 0.435,
	deep: 21.4,
	back: { high: 2.4, thick: 0.24 },
	top: 8.6,
	low: 0.3,
	fence: 1.1,
	open: [true, true],
	entries: [
		{
			blocks: ['A', 'B', 'C'],
			gate: 'SÜD I',
			via: [
				[62, 0, 53],
				[33.8, 0, 53],
				[33.8, 0, 42.2]
			],
			s: 0.6,
			d: 0.6
		},
		{
			blocks: ['D', 'E'],
			gate: 'SÜD II',
			via: [[-18.75, 0, 41.9]],
			s: 49.6,
			d: 0.6
		}
	]
};

export const STANDS: readonly Stand[] = [LONG, EAST, CORNER, MAIN, WEST];
