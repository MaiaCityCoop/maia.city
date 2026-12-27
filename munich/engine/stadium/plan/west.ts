// The open terrace in the west, over the edge of the high bank: rows are true arcs round the goal,
// and it is deepest and highest in its middle. The lower steps lie on a bank of earth, the upper
// ones, up to thirty, on columns of concrete. Under them runs a level concourse with an entrance
// at either end, kiosks and toilets, and stairs that come up through mouths between both parts.
import type { Stand } from './rows';

/** Radius of the two bends, and of the flat bow between them; radians each one turns. */
const [BEND, BOW] = [12, 101.7];
const [TURNS, SWEEP] = [1.24867, 0.64425];
const LONG = 33.3 + 2 * BEND * TURNS + BOW * SWEEP;

/** The open cut between the main stand and the curve, from the street to the front. */
export const PASSAGE = 2.5;

export const WEST: Stand = {
	name: 'west',
	sign: 'WESTKURVE',
	edge: {
		from: [-17.5, 40.4],
		heading: -Math.PI / 2,
		pieces: [
			{ long: 33.3 },
			{ long: BEND * TURNS, r: BEND },
			{ long: BOW * SWEEP, r: BOW },
			{ long: BEND * TURNS, r: BEND }
		]
	},
	kind: 'standing',
	rows: 58,
	gap: 1.5,
	first: 0.6,
	tread: 0.4,
	rise: 0.19,
	cross: [{ after: 27, deep: 1.6 }],
	aisles: [
		3.2, 15, 27, 38.6, 40.4, 57.5, 63.1, 65.1, 77, 79.8, 81.8, 93.6, 96, 98, 105, 121, 128.1
	].map((s) => ({ s, wide: 1.2 })),
	// The study counts 8,800 for the whole curve; J may hold 2,000. The rest is shared by size.
	blocks: [
		{ name: 'F1', from: 0, to: 39.4, crowd: 'blue', holds: 2050 },
		{ name: 'F2', from: 39.4, to: 64.1, crowd: 'blue', holds: 2050 },
		{ name: 'G', from: 64.1, to: 80.8, crowd: 'blue', holds: 1350 },
		{ name: 'H', from: 80.8, to: 97, crowd: 'blue', holds: 1350 },
		{ name: 'J', from: 97, to: 128.8, crowd: 'blue', holds: 2000 }
	],
	space: 0.5,
	deep: [
		[0, 21.6],
		[33.5, 21],
		[38, 22.3],
		[42.4, 23.9],
		[46.9, 26.3],
		[53.8, 27],
		[64.2, 26.8],
		[81, 26.6],
		[97.2, 26.7],
		[110, 27.4],
		[116.2, 26.8],
		[122.3, 26],
		[128.8, 25.3]
	],
	back: { high: 1.1, thick: 0.2 },
	top: 0.2,
	sides: [PASSAGE, LONG],
	low: 0.3,
	fence: 2.2,
	open: [true, false],
	screens: [39.4, 64.1, 80.8, 97],
	holes: [{ from: -1, to: PASSAGE, low: 0, high: 99, what: 'passage' }],
	mouths: [51.5, 72.4, 88.9, 113].map((s) => ({ s, wide: 2.4, cut: 7 })),
	doors: [
		{ s: 45, wide: 5 },
		{ s: 118, wide: 5 }
	],
	entries: [
		{ blocks: ['F1'], gate: 'SÜD II', via: [[-18.75, 0, 41.2]], s: 3.4, d: 0.8 },
		{ blocks: ['F2'], gate: 'WEST', via: [], s: 0, d: 0, mouth: 0 },
		{ blocks: ['G'], gate: 'WEST', via: [], s: 0, d: 0, mouth: 1 },
		{ blocks: ['H'], gate: 'NORDWEST', via: [], s: 0, d: 0, mouth: 2 },
		{ blocks: ['J'], gate: 'NORDWEST', via: [], s: 0, d: 0, mouth: 3 }
	]
};
