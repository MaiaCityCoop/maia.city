// Who lives at the lake and where they spend their minutes. The kinds are the lake's own; how many
// there are and where they graze and swim is chosen: geese on the lawns by the water, where the
// English Garden's geese are, mallards wherever somebody might throw bread, coots off the islands.
import { between, chance } from '../../../people/random';
import { KINDS } from '../birds/list';
import type { Flight } from './flight';
import type { FlockPlan, Member, Pt, Stop } from './flock';
import type { Mood } from './habits';
import type { Swoop } from './swoop';

const kindOf = (name: string) => KINDS.findIndex((k) => k.name === name);
const GOOSE = kindOf('greylag');
const DRAKE = kindOf('drake');
const HEN = kindOf('hen');
const COOT = kindOf('coot');
const SWAN = kindOf('swan');
const HERON = kindOf('heron');
const PIGEON = kindOf('pigeon');
const SPARROW = kindOf('sparrow');

type Pace = Pick<Member, 'room' | 'walk' | 'swim' | 'wade'>;
const PACE: Record<number, Pace> = {
	[GOOSE]: { room: 0.9, walk: 0.55, swim: 0.55, wade: 0.14 },
	[DRAKE]: { room: 0.62, walk: 0.42, swim: 0.45, wade: 0.06 },
	[HEN]: { room: 0.62, walk: 0.42, swim: 0.45, wade: 0.06 },
	[COOT]: { room: 0.8, walk: 0.4, swim: 0.42, wade: 0.06 },
	[SWAN]: { room: 1.5, walk: 0.45, swim: 0.55, wade: 0.2 },
	[HERON]: { room: 2, walk: 0.2, swim: 0.2, wade: 0.32 },
	[PIGEON]: { room: 0.32, walk: 0.32, swim: 0.1, wade: 0.03 },
	[SPARROW]: { room: 0.2, walk: 0.4, swim: 0.1, wade: 0.01 }
};

const member = (kind: number, n: number, more: Partial<Member> = {}): Member => ({
	kind,
	size: between(0.93, 1.06, chance(kind * 1000 + n, 1)),
	...PACE[kind]!,
	...more
});
const many = (count: number, seed: number, make: (n: number, i: number) => Member): Member[] =>
	Array.from({ length: count }, (_, i) => make(seed + i, i));

/** A family: the goose leads, her young follow, the gander comes last and keeps watch. */
const family = (count: number, seed: number): Member[] =>
	many(count, seed, (n, i) =>
		member(GOOSE, n, {
			guard: i === count - 1 || i === 5,
			size: i === count - 1 ? 1.07 : between(0.9, 1.02, chance(n, 2))
		})
	);
const pairs = (count: number, seed: number) =>
	many(count, seed, (n) => member(chance(n, 3) < 0.55 ? DRAKE : HEN, n));
const coots = (count: number, seed: number) =>
	many(count, seed, (n) => member(COOT, n, { diver: true }));

/** Stops in a round: places, the seconds spent at each, how far they spread, and what they do. */
const rounds = (
	corners: readonly Pt[],
	stay: number,
	wide: number,
	moods: readonly Mood[]
): Stop[] => corners.map((at, i) => ({ at, stay, wide, mood: moods[i % moods.length]! }));

const flock = (
	name: string,
	members: Member[],
	stops: readonly Stop[],
	shift: number,
	more: Partial<FlockPlan> = {}
): FlockPlan => ({
	...{ name, members, stops, shift },
	...{ gap: members[0]!.room * 1.15, seed: name.length * 97 + members.length },
	...more
});
const land = { only: 'land' } as const;
const water = { only: 'water' } as const;

/** Down the long side of the lake, over the trees in the south, and in again from the west. */
const ROUND: Flight = {
	over: [
		[1476, -2592, 0.5],
		[1500, -2592, 3],
		[1560, -2596, 14],
		[1640, -2585, 30],
		[1730, -2500, 42],
		[1690, -2350, 44],
		[1560, -2300, 42],
		[1430, -2360, 38],
		[1372, -2460, 34],
		[1392, -2560, 24],
		[1424, -2590, 11],
		[1455, -2580, 3]
	],
	lasts: 74,
	beside: 1.5
};
/** Mallards go quicker, from the south bay to the west and just over the tops of the trees. */
const HOP: Flight = {
	over: [
		[1561, -2412, 0.6],
		[1545, -2428, 6],
		[1515, -2458, 17],
		[1470, -2500, 23.5],
		[1452, -2540, 16],
		[1460, -2570, 4.5]
	],
	lasts: 21,
	beside: 1.1
};
const BACK: Flight = {
	over: [
		[1490, -2566, 0.6],
		[1502, -2550, 4],
		[1500, -2500, 10],
		[1510, -2450, 11],
		[1535, -2415, 5]
	],
	lasts: 20,
	beside: 1.1
};

const GEESE: readonly FlockPlan[] = [
	// The family of the west shore: from the lawn over the path, a rest on the bank, a bath, back.
	flock(
		'west family',
		family(9, 100),
		[
			{ at: [1413.6, -2452], stay: 90, wide: 2.4, mood: 'rest' },
			{ at: [1425, -2460], stay: 40, wide: 3, mood: 'bathe' },
			{ at: [1442, -2447], stay: 30, wide: 5, mood: 'loaf' },
			{ at: [1417.6, -2436], stay: 20, wide: 2, mood: 'graze' },
			{ at: [1388, -2428], stay: 110, wide: 6, mood: 'graze' }
		],
		30
	),
	// On the lawn under the old trees in the south, and down to the bay.
	flock(
		'south family',
		family(11, 200),
		[
			{ at: [1577, -2303], stay: 150, wide: 5.5, mood: 'graze' },
			{ at: [1560, -2321], stay: 40, wide: 4, mood: 'graze' },
			{ at: [1550, -2337], stay: 30, wide: 2.5, mood: 'rest' },
			{ at: [1540, -2352], stay: 45, wide: 5, mood: 'bathe' },
			{ at: [1552.5, -2334], stay: 10, wide: 2, mood: 'graze' }
		],
		60
	),
	flock(
		'Hochzeitswiese',
		family(14, 300),
		// biome-ignore format: a round of places
		rounds([[1600, -2268], [1585, -2262], [1596, -2252]], 150, 8, ['graze', 'rest', 'graze']),
		0,
		land
	),
	flock(
		'Bauerwiese',
		family(12, 400),
		// biome-ignore format: a round of places
		rounds([[1702, -2250], [1716, -2262], [1712, -2244]], 150, 8, ['graze', 'graze', 'rest']),
		80,
		land
	),
	// Seven that fly: up once in eight minutes, over the trees and back into the water.
	flock(
		'flying geese',
		family(7, 500),
		[
			{ at: [1462, -2592], stay: 70, wide: 3, mood: 'loaf', fly: ROUND },
			{ at: [1482, -2570], stay: 60, wide: 4, mood: 'bathe' },
			{ at: [1500, -2580], stay: 60, wide: 5, mood: 'rest' }
		],
		62,
		water
	)
];

/** Rounds on the water: name, birds, places, seconds, metres, moods, shift. */
type Raft = readonly [string, Member[], readonly Pt[], number, number, readonly Mood[], number];
// biome-ignore format: a table
const RAFTS: readonly Raft[] = [
	['west mallards', pairs(8, 600), [[1423.5, -2456], [1434, -2442], [1431, -2470]], 90, 4, ['beg', 'feed', 'loaf'], 40],
	// Three flocks know where bread is thrown (FEEDERS in folk/cast.ts); one hardly ever leaves.
	['bread mallards', pairs(7, 1050), [[1409.6, -2473], [1412.5, -2476], [1409, -2471.5]], 130, 2.2, ['beg', 'loaf', 'beg'], 20],
	['bank mallards', pairs(5, 640), [[1431.4, -2430.6], [1440, -2436], [1434, -2424]], 100, 2.2, ['loaf', 'feed', 'beg'], 30],
	['south mallards', pairs(9, 660), [[1601.2, -2381], [1590, -2378], [1603.5, -2382]], 90, 2.6, ['beg', 'loaf', 'beg'], 35],
	['garden mallards', pairs(10, 700), [[1646.8, -2530], [1647.5, -2533], [1640, -2530]], 90, 2.6, ['beg', 'beg', 'loaf'], 30],
	['hire mallards', pairs(6, 740), [[1652, -2638], [1645, -2652], [1660, -2634]], 90, 3.5, ['loaf', 'feed', 'loaf'], 10],
	['sleepers', pairs(6, 780), [[1453, -2416], [1449, -2423]], 200, 2.4, ['rest', 'loaf'], 60],
	['raft', pairs(12, 820), [[1500, -2370], [1520, -2390], [1488, -2392]], 100, 9, ['rest', 'loaf', 'feed'], 0],
	// Coots, always a little apart and never quite at peace.
	['west coots', coots(6, 900), [[1440, -2452], [1450, -2470], [1436, -2484]], 80, 7, ['feed', 'loaf', 'feed'], 15],
	['south coots', coots(6, 940), [[1586, -2394], [1570, -2386], [1580, -2412]], 80, 7, ['feed', 'loaf', 'feed'], 50],
	['isle coots', coots(7, 980), [[1512, -2500], [1505, -2475], [1498, -2520]], 80, 8, ['feed', 'loaf', 'feed'], 5],
	['garden coots', coots(4, 1020), [[1630, -2508], [1622, -2526], [1634, -2540]], 80, 6, ['loaf', 'feed', 'feed'], 65]
];

const SWANS: readonly FlockPlan[] = [
	// The swans keep to the open water of the west side and come by for bread.
	flock(
		'swans',
		// She leads, her young follow in a line, he comes last: so they swim on photographs.
		[
			member(SWAN, 1, { size: 0.96 }),
			...many(5, 20, (n) =>
				member(SWAN, n, { size: 0.5 + 0.05 * chance(n, 4), young: 1, room: 0.8 })
			),
			member(SWAN, 2, { guard: true, size: 1.03 })
		],
		rounds(
			// biome-ignore format: a round of places
			[[1441, -2463], [1452, -2490], [1470, -2462], [1448, -2438]],
			45,
			4,
			['loaf', 'feed', 'loaf', 'bathe']
		),
		12,
		{ ...water, gap: 1.05 }
	),
	flock(
		'south swans',
		[member(SWAN, 3), member(SWAN, 4)],
		// biome-ignore format: a round of places
		rounds([[1590, -2402], [1574, -2422], [1600, -2432]], 60, 4, ['loaf', 'feed', 'rest']),
		25,
		{ ...water, gap: 3 }
	)
];

const OTHERS: readonly FlockPlan[] = [
	// Ducks on the bank, asleep in the grass with one eye open.
	flock(
		'bank sleepers',
		pairs(5, 800),
		// biome-ignore format: a round of places
		rounds([[1421.5, -2434], [1420, -2437.5]], 220, 1.5, ['rest', 'rest']),
		60,
		land
	),
	flock(
		'flying mallards',
		pairs(6, 860),
		[
			{ at: [1572, -2402], stay: 60, wide: 3, mood: 'loaf', fly: HOP },
			{ at: [1472, -2578], stay: 60, wide: 4, mood: 'feed', fly: BACK }
		],
		225.5,
		water
	),
	// Under the tables of the beer garden, as long as nobody claps.
	flock(
		'garden pigeons',
		many(11, 1100, (n) => member(PIGEON, n)),
		// biome-ignore format: a round of places
		rounds([[1664, -2538], [1674, -2530], [1668, -2546]], 100, 3.6, ['feed', 'feed', 'loaf']),
		20,
		land
	),
	flock(
		'garden sparrows',
		many(12, 1200, (n) => member(SPARROW, n)),
		// biome-ignore format: a round of places
		rounds([[1661, -2543], [1666, -2535], [1672, -2541]], 90, 2.4, ['feed', 'feed', 'feed']),
		10,
		land
	)
];

/** One heron to an island's edge, looking out over the water. */
const heronAt = (at: Pt, face: number, n: number): FlockPlan =>
	flock(
		`heron ${n}`,
		[member(HERON, n)],
		[
			{ at, stay: 260, wide: 0, mood: 'watch', face },
			{ at: [at[0] + 0.5, at[1] + 0.4], stay: 200, wide: 0, mood: 'watch', face: face - 0.5 }
		],
		n * 71
	);

export const RESIDENTS: readonly FlockPlan[] = [
	...GEESE,
	...SWANS,
	...RAFTS.map(([name, birds, at, stay, wide, moods, shift]) =>
		flock(name, birds, rounds(at, stay, wide, moods), shift, water)
	),
	...OTHERS,
	heronAt([1458, -2527.4], 3.8, 1),
	heronAt([1539, -2452.6], 3.2, 2),
	heronAt([1486.6, -2541], 1.7, 3)
];

/** Swallows from the bridge and the boat hire; each hunts over its own part of the lake. */
export const SWALLOWS: readonly Swoop[] = (
	[
		[1455, -2465, 42, 46],
		[1500, -2430, 60, 40],
		[1610, -2440, 44, 50],
		[1630, -2520, 34, 48],
		[1600, -2610, 60, 40],
		[1470, -2610, 50, 34]
	] as const
).flatMap(([x, z, wide, deep], i) =>
	[0, 1, 2].map((k) => ({ at: [x, z] as const, wide, deep, seed: 1300 + i * 10 + k }))
);
