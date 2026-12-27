// The ways into the inner courtyards: which house each leads through, how wide and high it is, what
// kind of gateway it is and when its gate stands open. The bake finds them (munich/bake/ways) and
// stores them with the houses; this reads them back. Pure numbers, nothing is drawn here.
//
//   const ways = waysIn(baked.buildings.arrays, height);
//   ways[0].from, ways[0].to          the middle of its two mouths, on the wall's face
//   floorAt(way, t), ceilingAt(way, s)   heights as the city counts them
//   gateAt(way, hour, near)           0 shut, 1 wide open
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';

/**
 * vault: an old house's vaulted passage behind a wooden gate of two wings; flat: a flat ceiling and
 * the same gate; grille: iron bars one sees through; steel: a modern gate; drive: a drive to the
 * garages, wide and with a folding gate.
 */
export const KINDS = ['vault', 'flat', 'grille', 'steel', 'drive'] as const;
export type WayKind = (typeof KINDS)[number];

/** Where a way meets a wall: the house, which of its stretches (`h.rings.flat()[stretch]`), and
 * the metres along it from its corner a to the middle of the way. */
export type Mouth = { house: number; stretch: number; u: number };

export type WayIn = {
	id: number;
	/** The middle of the mouth on the street's side, and of the one in the yard. */
	from: Pt;
	to: Pt;
	/** One metre along it, from the street inwards. */
	dir: Pt;
	length: number;
	wide: number;
	/** From the floor at its higher end to the crown of the vault or to the ceiling, which is level.
	 * Under low eaves that is above the wall: there the gateway is a portal of its own, as on a farm. */
	high: number;
	kind: WayKind;
	/** The ground's height at both mouths. */
	low: number;
	far: number;
	/** Steps between them where a ramp would be too steep, else 0. */
	steps: number;
	outer: Mouth;
	inner: Mouth;
	/** All houses it leads through, by their number. */
	houses: number[];
	/** The yard it opens, and the yard it comes from: 1 for the street. */
	yard: number;
	parent: number;
	/** 1 for a front yard, 2 for the one behind it, and so on. */
	depth: number;
	/** 0..1, the same in every visit. */
	seed: number;
};

export type Yard = {
	id: number;
	/** Its middle: the place farthest from all walls, and how far that is. */
	at: Pt;
	room: number;
	/** Square metres one can stand on. */
	area: number;
	/** The number of the way that opens it. */
	way: number;
	depth: number;
};

/** Numbers per way and per yard in the file; the houses of all ways follow one after the other. */
export const WORDS = { way: 19, yard: 7 } as const;
/** The steepest ramp, and the height of a step. */
export const [RAMP, STEP] = [0.12, 0.17];

/** A steady number in 0..1 for the n-th choice about a way. */
export function chance(way: Pick<WayIn, 'seed'>, n: number): number {
	const v = Math.sin((way.seed + 0.219) * 917.3 + n * 61.71) * 43758.5453;
	return v - Math.floor(v);
}

export type Stored = Omit<WayIn, 'dir' | 'length' | 'steps' | 'id' | 'seed'>;

/** What the bake stores: whole centimetres, so the same map gives the same bytes. */
export function packWays(ways: readonly Stored[], yards: readonly Yard[]): Arrays {
	const cm = (v: number) => Math.round(v * 100);
	const mouth = ({ house, stretch, u }: Mouth) => [house, stretch, cm(u)];
	return {
		ways: new Int32Array(
			ways.flatMap((w) => [
				...[...w.from, ...w.to, w.wide, w.high].map(cm),
				KINDS.indexOf(w.kind),
				...mouth(w.outer),
				...mouth(w.inner),
				...[w.yard, w.parent, w.depth, w.houses.length],
				...[w.low, w.far].map(cm)
			])
		),
		wayHouses: new Int32Array(ways.flatMap((w) => w.houses)),
		yards: new Int32Array(
			yards.flatMap((y) => [y.id, ...y.at.map(cm), cm(y.room), Math.round(y.area), y.way, y.depth])
		)
	};
}

/** All ways into the yards; none for a map that was baked without them. The floors lie as high as
 * they were baked, or on the land that is given. */
export function waysIn(arrays: Arrays, height?: HeightAt): WayIn[] {
	const [ways, own] = [arrays.ways, arrays.wayHouses];
	if (!ways || !own) return [];
	const out: WayIn[] = [];
	let first = 0;
	for (let at = 0; at < ways.length; at += WORDS.way) {
		const w = ways.subarray(at, at + WORDS.way);
		const m = (k: number) => w[k]! / 100;
		const [from, to]: Pt[] = [
			[m(0), m(1)],
			[m(2), m(3)]
		];
		const length = Math.hypot(to![0] - from![0], to![1] - from![1]);
		const [low, far] = height ? [height(...from!), height(...to!)] : [m(17), m(18)];
		const rise = Math.abs(far - low);
		out.push({
			id: out.length,
			from: from!,
			to: to!,
			dir: [(to![0] - from![0]) / length, (to![1] - from![1]) / length],
			length,
			wide: m(4),
			high: m(5),
			kind: KINDS[w[6]!]!,
			low,
			far,
			steps: rise > length * RAMP ? Math.ceil(rise / STEP) : 0,
			outer: { house: w[7]!, stretch: w[8]!, u: m(9) },
			inner: { house: w[10]!, stretch: w[11]!, u: m(12) },
			yard: w[13]!,
			parent: w[14]!,
			depth: w[15]!,
			houses: [...own.subarray(first, (first += w[16]!))],
			seed: Math.abs(Math.sin(from![0] * 12.9898 + from![1] * 78.233) * 43758.5453) % 1
		});
	}
	return out;
}

/** All yards the ways open. */
export function yardsIn(arrays: Arrays): Yard[] {
	const y = arrays.yards;
	if (!y) return [];
	return Array.from({ length: y.length / WORDS.yard }, (_, i): Yard => {
		const k = i * WORDS.yard;
		return {
			id: y[k]!,
			at: [y[k + 1]! / 100, y[k + 2]! / 100],
			room: y[k + 3]! / 100,
			area: y[k + 4]!,
			way: y[k + 5]!,
			depth: y[k + 6]!
		};
	});
}

/** The place `t` metres in from the street's mouth and `s` metres to the right of the middle. */
export const placeIn = ({ from, dir }: Pick<WayIn, 'from' | 'dir'>, t: number, s: number): Pt => [
	from[0] + dir[0] * t - dir[1] * s,
	from[1] + dir[1] * t + dir[0] * s
];

/** Where a point lies in a way: metres in from the street's mouth, metres right of its middle. */
export const onWay = ({ from, dir }: Pick<WayIn, 'from' | 'dir'>, x: number, z: number): Pt => [
	(x - from[0]) * dir[0] + (z - from[1]) * dir[1],
	(z - from[1]) * dir[0] - (x - from[0]) * dir[1]
];

/** How high the floor is `t` metres in: a ramp, or whole steps where it would be too steep. */
export function floorAt({ low, far, length, steps }: WayIn, t: number): number {
	const share = Math.min(Math.max(t / length, 0), 1);
	const k = steps ? Math.min(Math.floor(share * steps), steps) / steps : share;
	return low + (far - low) * k;
}

/** How far a vault springs below its crown, as a share of its width: a flat, basket-like arch. */
export const SPRING = 0.24;
/** How high the ceiling is `s` metres right of the middle. */
export function ceilingAt({ kind, wide, high, low, far }: WayIn, s: number): number {
	const crown = Math.max(low, far) + high;
	if (kind !== 'vault') return crown;
	const k = Math.min(Math.abs(s) / (wide / 2), 1);
	return crown - wide * SPRING * (1 - Math.sqrt(1 - k * k));
}

/** Metres from which somebody with a key opens a gate that is shut. */
const REACH = [2.2, 4.5] as const;

/**
 * How far a gate stands open, 0 to 1, at this hour and with the walker so many metres away. In the
 * day nearly all stand open; at night half are shut, but open for whoever comes near.
 */
export function gateAt(way: Pick<WayIn, 'seed'>, hour: number, near = Infinity): number {
	const opens = 5.5 + chance(way, 1) * 2;
	const shuts = 19.5 + chance(way, 2) * 3;
	// It takes a minute to push the wings to the wall and hook them in.
	const day = Math.min((hour - opens) * 60, (shuts - hour) * 60, 1);
	const always = chance(way, 3) < 0.5;
	const never = chance(way, 4) < 0.05;
	const own = always ? 1 : never ? 0 : Math.max(day, 0);
	const key = Math.min(Math.max((REACH[1] - near) / (REACH[1] - REACH[0]), 0), 1);
	return Math.max(own, key);
}

/** One end of a way in a house's wall; `inside` is the end that looks into the yard. */
export type Opened = { way: WayIn; mouth: Mouth; inside: boolean };

/** All mouths by the house they open, for whoever draws walls, shops and doors around them. */
export function mouthsOf(ways: readonly WayIn[]): Map<number, Opened[]> {
	const by = new Map<number, Opened[]>();
	const put = (way: WayIn, mouth: Mouth, inside: boolean) => {
		const list = by.get(mouth.house);
		if (list) list.push({ way, mouth, inside });
		else by.set(mouth.house, [{ way, mouth, inside }]);
	};
	for (const way of ways) {
		put(way, way.outer, false);
		put(way, way.inner, true);
	}
	return by;
}
