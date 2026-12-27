// The ground between the stands and the street: the level forecourt, the outer walls with their
// gates, ticket windows, kiosks and huts, the benches and the tunnel. The outline is the map's, the
// names of the gates are the city's (Nord, Ost, Süd I, Süd II, West, VIP and team); where along the
// outline a gate stands, and every hut, is estimated: the map does not say.
import type { Pt } from '../../../city/geo';

/** Level or evenly rising ground: `y` at the first corner, `slope` in metres per metre of x and z. */
export type Flat = { name: string; ring: readonly Pt[]; y: number; slope?: Pt; paved: Paving };
export type Paving = 'grass' | 'asphalt' | 'slabs' | 'concrete' | 'gravel';

/** The outline in the east, from the main stand round to the long stand. */
export const EASTERN: readonly Pt[] = [
	[32.6, 62.1],
	[75.2, 62.4],
	[80.1, 55.8],
	[83.5, 25.2],
	[83.4, -48.9],
	[81.8, -52],
	[72.2, -57.4],
	[64.6, -59.1],
	[57.6, -59.3]
];

export const FLATS: readonly Flat[] = [
	{
		name: 'inside',
		ring: [
			[-74, -46],
			[-50, -67],
			[57.6, -67.4],
			[57.6, -59.3],
			[72.2, -57.4],
			[81.8, -52],
			[83.6, -48.9],
			[83.6, 25.2],
			[80.2, 55.8],
			[75.2, 62.5],
			[-17.5, 62.1],
			[-74, 50]
		],
		y: 0,
		paved: 'asphalt'
	},
	{
		name: 'east pavement',
		ring: [
			[83.4, -52],
			[91, -52],
			[91, 30],
			[86, 72],
			[75, 72],
			[75.2, 62.4],
			[80.1, 55.8],
			[83.5, 25.2]
		],
		y: 0,
		paved: 'slabs'
	},
	{
		// The path between the curve and the edge of the high bank.
		name: 'bank path',
		ring: [
			[-46, -76],
			[-72, -70],
			[-86, -58],
			[-94, -42],
			[-98, -20],
			[-99, 8],
			[-98, 34],
			[-98, 66],
			[-17.5, 66],
			[-17.5, 60],
			[-60, 56],
			[-80, 40],
			[-86, 0],
			[-80, -40],
			[-50, -60]
		],
		y: 0,
		paved: 'asphalt'
	},
	{
		name: 'south pavement',
		ring: [
			[-88, 62],
			[-17.5, 62],
			[75.2, 62.4],
			[75.6, 66.4],
			[-88, 66]
		],
		y: 0,
		paved: 'slabs'
	}
];

export type Gate = {
	name: 'NORD' | 'OST' | 'SÜD I' | 'SÜD II' | 'WEST' | 'NORDWEST' | 'VIP';
	x: number;
	z: number;
	/** Heading of somebody who walks in. */
	in: number;
	wide: number;
	/** Turnstiles side by side; 0 for a plain gate or door. */
	stiles: number;
	/** Blocks one gets to from here. */
	to: readonly string[];
};
const [NORTHWARD, WESTWARD] = [0, -Math.PI / 2];
export const GATES: readonly Gate[] = [
	{
		name: 'NORD',
		x: 83.4,
		z: -40,
		in: WESTWARD,
		wide: 7,
		stiles: 5,
		to: ['L', 'M', 'N', 'O']
	},
	{ name: 'OST', x: 83.5, z: 2.6, in: WESTWARD, wide: 6, stiles: 3, to: ['P'] },
	{ name: 'SÜD I', x: 70, z: 62.4, in: NORTHWARD, wide: 6, stiles: 4, to: ['A', 'Q'] },
	{ name: 'VIP', x: 7.5, z: 62.1, in: NORTHWARD, wide: 3, stiles: 0, to: ['B', 'C'] },
	{ name: 'SÜD II', x: -18.75, z: 62, in: NORTHWARD, wide: 2.4, stiles: 3, to: ['D', 'E', 'F1'] },
	{ name: 'WEST', x: -81.66, z: 49.32, in: 0.975, wide: 5, stiles: 5, to: ['F2', 'G'] },
	{ name: 'NORDWEST', x: -80.98, z: -52.4, in: 2.243, wide: 5, stiles: 5, to: ['H', 'J'] }
];
/** Height of an opening, of the outer wall and of a turnstile. */
export const GATE = {
	high: 2.6,
	wall: 3.2,
	thick: 0.3,
	stile: { wide: 0.62, high: 1.05 }
} as const;

export type Wall = {
	from: Pt;
	to: Pt;
	/** Heights over the grass between which nobody passes. */
	low: number;
	high: number;
	thick: number;
	kind: 'fence' | 'screen' | 'wall' | 'side' | 'rail' | 'outer' | 'hut';
	name: string;
};

/** A line of wall with its gates left open. */
function gaps(from: Pt, to: Pt, how: Omit<Wall, 'from' | 'to'>): Wall[] {
	const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
	const cuts: Pt[] = [];
	for (const g of GATES) {
		const [dx, dz] = [g.x - from[0], g.z - from[1]];
		const u = dx * ux + dz * uz;
		if (Math.abs(dz * ux - dx * uz) < 0.6 && u > 0 && u < long)
			cuts.push([u - g.wide / 2, u + g.wide / 2]);
	}
	const out: Wall[] = [];
	let u = 0;
	const put = (a: number, b: number) => {
		if (b - a < 0.05) return;
		const [p, q]: Pt[] = [
			[from[0] + ux * a, from[1] + uz * a],
			[from[0] + ux * b, from[1] + uz * b]
		];
		out.push({ from: p!, to: q!, ...how });
	};
	for (const [a, b] of cuts.sort((p, q) => p[0] - q[0])) {
		put(u, a);
		u = b;
	}
	put(u, long);
	return out;
}

/** The wall round the forecourt, with an opening at every gate. */
export const outerWalls = (): Wall[] =>
	EASTERN.slice(1).flatMap((to, i) =>
		gaps(EASTERN[i]!, to, {
			low: 0,
			high: GATE.wall,
			thick: GATE.thick,
			kind: 'outer',
			name: 'outer wall'
		})
	);

/** A small building: its front looks along `face`; `long` along the front, `wide` from it back. */
export type Hut = {
	name: string;
	what: 'tickets' | 'kiosk' | 'toilets' | 'stairs';
	x: number;
	z: number;
	face: number;
	long: number;
	wide: number;
	high: number;
};
const [NORTH, EAST, WEST] = [0, Math.PI / 2, -Math.PI / 2];
/** Tickets are sold in the north, in the south-east and at the curve; sizes are estimated. */
export const HUTS: readonly Hut[] = [
	{
		name: 'tickets north',
		what: 'tickets',
		x: 82,
		z: -29,
		face: EAST,
		long: 7,
		wide: 2.4,
		high: 2.7
	},
	{
		name: 'tickets south',
		what: 'tickets',
		x: 79.6,
		z: 44,
		face: EAST,
		long: 5,
		wide: 2.2,
		high: 2.7
	},
	{ name: 'kiosk north', what: 'kiosk', x: 79, z: -16, face: WEST, long: 8, wide: 3, high: 2.8 },
	{ name: 'kiosk south', what: 'kiosk', x: 52, z: 59.6, face: NORTH, long: 9, wide: 3, high: 2.8 },
	{ name: 'toilets', what: 'toilets', x: 78.6, z: 24, face: WEST, long: 11, wide: 3.6, high: 3 },
	{
		name: 'tower west',
		what: 'stairs',
		x: -23,
		z: -69.4,
		face: NORTH,
		long: 6,
		wide: 3.4,
		high: 9.5
	},
	{
		name: 'tower east',
		what: 'stairs',
		x: 31,
		z: -69.4,
		face: NORTH,
		long: 6,
		wide: 3.4,
		high: 9.5
	}
];
/** What stands along the grass: benches of the two teams, the tunnel, boards round the pitch. */
export const PITCHSIDE = {
	benches: [
		{ team: 'home', x: -9, z: 38.6, long: 8.5, seats: 14 },
		{ team: 'guest', x: 24, z: 38.6, long: 8.5, seats: 14 }
	],
	bench: { deep: 1.3, high: 2 },
	/** Where the players come out: from under the main stand. */
	tunnel: { x: 7.5, z: 40.7, wide: 3, high: 2.3, out: 5 },
	boards: { off: 4.2, high: 0.9, thick: 0.12 },
	/** Nets behind the goals over the front fence, by height and half length. */
	nets: { high: 6, half: 22 }
} as const;
