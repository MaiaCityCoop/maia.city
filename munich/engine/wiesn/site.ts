// The Theresienwiese as numbers: where the field ends, how its lanes run, what stands on them.
// Everything is told in the field's own metres: `a` across the central street, to the east, and
// `b` along it, to the south. Nought is where the cross street that leads from the Bavaria to the
// east meets the central street. The halls the map knows gave the direction of both.
import type { Pt } from '../../city/geo';

/** The crossing in metres from Marienplatz, and how far the field is turned clockwise from north. */
export const CROSSING: Pt = [-2004.5, 771];
export const TURN = 0.1273;
const [C, S] = [Math.cos(TURN), Math.sin(TURN)];

export const toCity = (a: number, b: number): Pt => [
	CROSSING[0] + a * C - b * S,
	CROSSING[1] + a * S + b * C
];
export const toField = (x: number, z: number): Pt => {
	const [dx, dz] = [x - CROSSING[0], z - CROSSING[1]];
	return [dx * C + dz * S, -dx * S + dz * C];
};

/** The oval of the field inside its belt of trees: a bent egg that keeps within three metres of
 * the outline on the map. */
export const OVAL = {
	a: 83.2,
	b: -101.8,
	wide: 224,
	long: 461,
	lean: -17.3,
	bow: -83.3,
	round: 2.5
} as const;
/** 0 in the middle of the field, 1 at its edge. */
export function oval(a: number, b: number): number {
	const v = (b - OVAL.b) / OVAL.long;
	const u = (a - OVAL.a - OVAL.lean * v - OVAL.bow * v * v) / OVAL.wide;
	return (Math.abs(u) ** OVAL.round + Math.abs(v) ** OVAL.round) ** (1 / OVAL.round);
}
/** Metres from the field's edge, positive outside; good to a tenth near the edge. */
export function offField(a: number, b: number): number {
	const f = oval(a, b);
	return (f - 1) * (Math.hypot(a - OVAL.a, b - OVAL.b) / Math.max(f, 0.05));
}

/** The Bavaria on her hill, looking east down the cross street. */
export const BAVARIA = { a: -197.7, b: 0, foot: 8.92, tall: 18.52 } as const;
/** The hall behind her: three wings round a court that opens to the field. */
export const HALL = {
	a: -209,
	wide: 66,
	/** From the back wall to the front of the two side wings. */
	deep: 32,
	base: 4.9,
	column: { n: 48, tall: 6.95, thick: 1.25 },
	eaves: 14.2,
	top: 16.7
} as const;
/** The level ground in front of the hall, and the grass and paths of the hill around it. */
export const TERRACE = { west: -240, east: -180, half: 44 } as const;
export const HILL = { west: -240, east: -138, north: -132, south: 128 } as const;
/** The stairs from the statue down to the field. */
export const STAIRS = { from: -180, to: -150, half: 3.9 } as const;
/** Old yews and shrubs beside the stairs: a, b, metres tall and wide. */
export const YEWS: readonly (readonly [number, number, number, number])[] = [
	[-181, 17, 12.5, 9.5],
	[-184, 24.5, 11.5, 9],
	[-179, -14, 13, 10.5],
	[-180, -31, 12.5, 10],
	[-186, 8.6, 3.2, 4.4],
	[-186, -8.4, 3.3, 3.9]
];

/** Streets of the field, each with its middle line and its width. */
export type Lane = { name: string; from: Pt; to: Pt; wide: number };
export const LANES: readonly Lane[] = [
	{ name: 'central', from: [0, -520], to: [0, 232], wide: 25 },
	{ name: 'cross', from: [-149, 0], to: [292, 0], wide: 21 },
	{ name: 'show', from: [151, -420], to: [151, 232], wide: 20 },
	{ name: 'north', from: [-60, -520], to: [120, -520], wide: 12 },
	{ name: 'first', from: [-124, -425], to: [246, -425], wide: 8 },
	{ name: 'second', from: [-124, -323], to: [262, -323], wide: 8 },
	{ name: 'third', from: [-124, -221], to: [270, -221], wide: 8 },
	{ name: 'fourth', from: [-124, -119], to: [270, -119], wide: 8 },
	{ name: 'fifth', from: [-124, 116.5], to: [215, 116.5], wide: 8 },
	{ name: 'south', from: [-124, 226], to: [180, 226], wide: 12 },
	{ name: 'west', from: [-119, -430], to: [-124, 232], wide: 9 },
	{ name: 'back', from: [122, -430], to: [122, 232], wide: 7 },
	{ name: 'east', from: [268, -330], to: [254, 120], wide: 7 }
];
/** Metres from a point to a lane's middle line. */
export function toLane({ from, to }: Lane, a: number, b: number): number {
	const [da, db] = [to[0] - from[0], to[1] - from[1]];
	const t = ((a - from[0]) * da + (b - from[1]) * db) / (da * da + db * db);
	const f = Math.min(Math.max(t, 0), 1);
	return Math.hypot(a - from[0] - da * f, b - from[1] - db * f);
}

/** A big tent. Its front looks at the central street; `side` 1 is the east of it. */
export type Front = 'house' | 'towers' | 'chalet' | 'castle' | 'sun' | 'crown';
export type Tent = {
	name: string;
	side: 1 | -1;
	/** Its middle along the street, its width there, and how deep it reaches. */
	b: number;
	wide: number;
	deep: number;
	eaves: number;
	ridge: number;
	front: Front;
	/** Paint of the wall and of its frames, and the canvas: one colour each, nearly always cream. */
	wall: number;
	trim: number;
	cloth: readonly [number, number];
};
/** Metres from the middle of the street to every front. */
export const SETBACK = 21.5;
const tent = (
	...[name, side, b, wide, deep, ridge, front, wall, trim, cloth]: [
		...[string, 1 | -1, number, number, number, number],
		...[Front, number, number, readonly [number, number]]
	]
): Tent => ({
	...{ name, side, b, wide, deep, ridge, front, wall, trim, cloth },
	eaves: 5.4
});
export const TENTS: readonly Tent[] = [
	tent(
		'Zum Goldenen Hirschen',
		1,
		-68,
		58,
		84,
		13.4,
		'sun',
		0xe9dcc0,
		0x2f5a3a,
		[0xe6dac2, 0xe6dac2]
	),
	tent('Isarflößer', 1, -170, 56, 84, 12.8, 'chalet', 0x94663c, 0xd8c9a4, [0xe2d6bf, 0xe2d6bf]),
	tent('Kronenwirt', 1, -272, 58, 80, 13.6, 'crown', 0xf0e6cf, 0xa5322b, [0xe9ddc6, 0xe9ddc6]),
	tent('Zur Lindenalm', 1, -374, 52, 76, 12.4, 'house', 0xd8b25c, 0x3b5f42, [0x7f9684, 0x7f9684]),
	tent('Sieben Raben', -1, -68, 58, 80, 13.4, 'castle', 0xd9d2c0, 0x274a73, [0xdfd6c3, 0xdfd6c3]),
	tent('Rautenburg', -1, -170, 60, 80, 13.8, 'towers', 0xe7e3d6, 0x2f6fa8, [0xeadfca, 0xeadfca]),
	tent('Himmelsleiter', -1, -272, 56, 78, 13.0, 'sun', 0x9fc2dc, 0xf0ead8, [0xe4dbc8, 0xe4dbc8]),
	tent('Löwengrube', -1, -374, 54, 72, 12.6, 'house', 0xc9a24e, 0x5a2f22, [0xddd0b8, 0xddd0b8]),
	tent('Mühlrad', 1, 64, 54, 82, 12.8, 'chalet', 0x9c6b40, 0xe6dcc0, [0xe7dcc4, 0xe7dcc4]),
	tent('Fischerkönig', 1, 168, 50, 80, 12.4, 'house', 0xb9d0c2, 0x2d5e66, [0xe3dac8, 0xe3dac8]),
	tent('Zwei Türme', -1, 64, 58, 78, 13.6, 'towers', 0xefe3c6, 0x7a2a22, [0xe8dbc0, 0xe8dbc0]),
	tent('Alte Post', -1, 168, 50, 76, 12.2, 'castle', 0xe2c678, 0x4b3a2a, [0x748b78, 0x748b78])
];
/** Whether a point lies on a tent's ground, `more` metres around it included. */
export function inTent(t: Tent, a: number, b: number, more = 0): boolean {
	const deep = a * t.side - SETBACK;
	return deep > -more && deep < t.deep + more && Math.abs(b - t.b) < t.wide / 2 + more;
}

/** Fair rides: the middle and the half of the ground each takes. */
export type RideName =
	| 'wheel'
	| 'coaster'
	| 'drop'
	| 'chains'
	| 'boats'
	| 'slide'
	| 'cars'
	| 'mouse'
	| 'disc'
	| 'crinoline'
	| 'ghosts';
export type Ride = { name: RideName; a: number; b: number; half: Pt };
/** Every front stands some steps back from the edge of the show street. */
export const RIDES: readonly Ride[] = [
	{ name: 'wheel', a: 190, b: 134, half: [16, 26] },
	{ name: 'slide', a: 177, b: 58, half: [9, 9] },
	{ name: 'coaster', a: 202, b: -64, half: [31, 45] },
	{ name: 'drop', a: 177, b: -140, half: [9, 9] },
	{ name: 'chains', a: 182, b: -176, half: [14, 14] },
	{ name: 'boats', a: 182, b: -248, half: [15, 9] },
	{ name: 'cars', a: 182, b: -286, half: [15, 21] },
	{ name: 'mouse', a: 191, b: -376, half: [22, 34] },
	{ name: 'disc', a: 178, b: -204.5, half: [10, 10] },
	{ name: 'crinoline', a: 178, b: 29, half: [10, 10] },
	{ name: 'ghosts', a: 177, b: 88, half: [9, 15] }
];
export const ride = (name: RideName): Ride => RIDES.find((r) => r.name === name)!;
/** The big wheel: 50 metres to its top, 40 cabins. */
export const WHEEL = { tall: 50, r: 23, cabins: 40, turn: 0.72 } as const;

/** The gate at the northern end of the central street. */
export const GATE = { b: -497, wide: 27, tall: 11 } as const;

/** A booth: the middle of its front, the way it looks (0 is east, a quarter turn is south). */
export type Booth = {
	a: number;
	b: number;
	turn: number;
	long: number;
	kind: number;
	seed: number;
};
const row = (a: number, turn: number, from: number, to: number, seed: number): Booth[] => {
	const out: Booth[] = [];
	let at = from;
	for (let n = 0; at < to - 4; n++) {
		const luck = Math.abs(Math.sin((seed * 91 + n * 17.3) * 12.9898) * 43758.5453) % 1;
		const long = luck < 0.35 ? 6 : luck < 0.75 ? 8 : 10;
		if (at + long > to) break;
		out.push({
			a,
			b: at + long / 2,
			turn,
			long,
			kind: (seed * 5 + n * 3) % 9,
			seed: seed * 64 + n
		});
		at += long + (n % 3 === 2 ? 2.6 : 0.7);
	}
	return out;
};
/** The same across the field: a row along the way from the statue to the east. */
const across = (b: number, turn: number, from: number, to: number, seed: number): Booth[] =>
	row(b, turn, from, to, seed).map((s) => ({ ...s, a: s.b, b: s.a }));
/** Nothing may stand in a lane that crosses here, or before a ride. */
function free({ a, b, long, turn }: Booth): boolean {
	if (Math.abs(Math.sin(turn)) > 0.7) return true;
	for (const lane of LANES) {
		const crosses = Math.abs(lane.from[1] - lane.to[1]) < 1;
		if (crosses && Math.abs(lane.from[1] - b) < lane.wide / 2 + long / 2 - 0.4) return false;
	}
	return a < 160 || RIDES.every((r) => Math.abs(r.b - b) > r.half[1] + long / 2 + 1);
}
/** Free stretches of the central street between two tents, from north to south. */
export function gaps(side: 1 | -1): Pt[] {
	const own = TENTS.filter((t) => t.side === side).sort((s, t) => s.b - t.b);
	return own.slice(1).map((t, i) => {
		const before = own[i]!;
		return [before.b + before.wide / 2 + 1.5, t.b - t.wide / 2 - 1.5];
	});
}
const half = Math.PI;
export const BOOTHS: readonly Booth[] = [
	...([1, -1] as const).flatMap((side) =>
		gaps(side).flatMap(([from, to], i) =>
			row(side * 14.2, side > 0 ? half : 0, from, to, (side > 0 ? 10 : 30) + i)
		)
	),
	...row(14.2, half, -484, -404, 50),
	...row(-14.2, 0, -484, -404, 51),
	...row(139.5, 0, -414, 224, 60),
	...row(163, half, -414, 224, 61),
	...row(14.2, half, 196, 220, 62),
	...row(-14.2, 0, 196, 220, 63),
	...([1, -1] as const).flatMap((side) => [
		...across(side * 13.4, (-side * half) / 2, 25, 116, 70 + side),
		...across(side * 13.4, (-side * half) / 2, -110, -25, 73 + side)
	])
].filter(free);

/** Masts with banners along the central street and the way to the statue. */
export const MASTS: readonly Pt[] = [
	...Array.from({ length: 27 }, (_, i) => -486 + i * 26).flatMap((b): Pt[] =>
		Math.abs(b) < 11
			? []
			: [
					[12.9, b],
					[-12.9, b]
				]
	),
	...[-136, -112, -88, -64, -40, 40, 64, 88, 112].flatMap((a): Pt[] => [
		[a, 11.4],
		[a, -11.4]
	])
];
