// What a hall is told in: its own metres, its numbers, and the types everybody who builds, fills
// or walks it shares. A hall's own metres are those of its tent (tents/tent.ts): x across it, 0 in
// the middle; y up from the gravel; z = 0 is the painted front, the hall reaches to z = -deep and
// the central street lies at z = +SETBACK. `face` is how far somebody is turned: 0 looks to the
// door (+z), a quarter turn looks to +x, so it is just `rotation.y` of a model that looks along +z.
import type { Tent } from '../site';
import type { Look } from './looks';

/** Boards on the gravel. */
export const FLOOR = 0.06;
/** Half the width of the high nave as a share of the tent's half, as in tents/tent.ts. */
export const NAVE = 0.47;
/** Metres from rib to rib, about; and how far the canvas sags between two of them. */
export const BAY = 5;
export const SAG = 0.14;
/** From the canvas to the inner face of the walls. */
export const LINING = 0.15;
/** The porches behind the doors, as deep as front.ts builds them, then the inner wall. */
export const PORCH = 4.6;
/** The kitchens at the far end. */
export const KITCHEN = 7.5;
/** Aisles: right behind the doors, before the kitchens, before the balcony. */
export const AISLE = { front: 3.2, back: 3.2, side: 2.3, cross: 2.4, column: 1 } as const;
/** Gaps between two pairs of tables where the rows run along the hall. */
export const GAP = 1.15;

/** A table with its two benches of raw wood; `out` is from the table's middle to a bench's. */
export const TABLE = { long: 2.2, wide: 0.66, high: 0.78, thick: 0.035 } as const;
export const BENCH = { long: 2.2, wide: 0.25, high: 0.48, thick: 0.03, out: 0.62 } as const;
/** Half the ground a set takes across its length: to the outer edges of its benches. */
export const SET = BENCH.out + BENCH.wide / 2;
/** Stairs to the balcony, rail of the balcony, and the slab it is made of. */
export const STAIR = { wide: 1.8, steps: 18, tread: 0.29 } as const;
export const GALLERY = { y: FLOOR + 3, thick: 0.26, rail: 1.02, gang: 1.5 } as const;
export const RUN = STAIR.steps * STAIR.tread;
/** A counter where beer is drawn. */
export const COUNTER = { high: 1.12, deep: 0.8 } as const;
/** What keeps clear of a walker: half a body, the step it takes, how tall it is. */
export const BODY = 0.28;
export const STEP = 0.38;
export const TALL = 1.75;

export type Pt = readonly [number, number];
/** Ground seen from above: x0 < x1, z0 < z1. */
export type Area = { x0: number; x1: number; z0: number; z1: number };
/** Something nobody walks through, from y0 to y1. */
export type Solid = Area & { y0: number; y1: number; what: What };
export type What =
	| ('front' | 'side' | 'back' | 'room' | 'column' | 'post' | 'box' | 'fence' | 'rail')
	| ('counter' | 'taps' | 'kitchen' | 'grill' | 'table' | 'stair');

export type Door = { x: number; wide: number; high: number };
/** Which part of the hall a table stands in. */
export type Zone = 'nave' | 'aisle' | 'box' | 'balcony' | 'gallery';
export type Table = {
	/** The middle of its top; y is the floor it stands on. */
	x: number;
	y: number;
	z: number;
	/** Whether its long side runs along the hall (z), or across it (x). */
	along: boolean;
	zone: Zone;
	/** Guests on each of its two benches. */
	per: 4 | 5;
	/** At which ends one comes to it from an aisle: towards less x (or z) is -1, towards more 1. */
	ends: readonly (-1 | 1)[];
	n: number;
};
/** A straight flight; one climbs from z = foot to z = head. */
export type Stair = { x0: number; x1: number; foot: number; head: number; y0: number; y1: number };
/** The bandstand: a round or eight-sided floor with a rail, and steps up to it at its back. */
export type Band = {
	x: number;
	z: number;
	r: number;
	y: number;
	sides: 8 | 32;
	/** Free ground all round, where people stand and dance. */
	pit: number;
	/** What is over it: a timber roof on posts, a great wreath, or nothing. */
	over: 'roof' | 'wreath' | 'open';
	steps: Stair;
};
/** A bar: guests and waitresses come from the side `face` looks to. */
export type Counter = Area & { y: number; face: number; taps: Pt[]; crew: Area };
/** A kitchen behind its hatches: the wall with holes stands at z1. */
export type Kitchen = Area & {
	kind: 'chicken' | 'stove';
	hatches: { x0: number; x1: number; low: number; high: number }[];
	/** Grills with rows of spits, or stoves, in which the fire glows to the front. */
	fires: Solid[];
};
/** A row of boxes under the balcony: low wooden walls between the ribs. */
export type Box = Area & { side: -1 | 1 };
/** What hangs: a lamp, a wreath of hops, or a garland from one place to another. */
export type Hung =
	| { kind: 'lamp' | 'small'; at: readonly [number, number, number] }
	| { kind: 'wreath' | 'star'; at: readonly [number, number, number]; r: number }
	/** A string of bulbs under a rib, from side to side of the nave: it follows the ceiling. */
	| { kind: 'bulbs'; at: readonly [number, number, number]; half: number }
	| {
			kind: 'rope';
			at: readonly [number, number, number];
			to: readonly [number, number, number];
			sag: number;
	  };

export type Hall = {
	tent: Tent;
	/** Its place in TENTS. */
	n: number;
	look: Look;
	/** Half the clear width, half the nave, and the x from which the balcony reaches to the wall. */
	half: number;
	nave: number;
	edge: number;
	/** z of every rib of the frame, from the front to the back. */
	ribs: number[];
	/** The ground one may walk on inside, without the porches. */
	room: Area;
	doors: Door[];
	aisles: Area[];
	tables: Table[];
	boxes: Box[];
	/** Low walls of boards between the last bench and the aisle of the waitresses. */
	fences: Area[];
	/** The balconies over the boxes, first the left one, then the right one; after them the pieces of
	 * the gallery over the kitchens, which joins both. Four flights lead up. */
	balconies: Area[];
	stairs: Stair[];
	band: Band;
	counters: Counter[];
	kitchens: Kitchen[];
	hung: Hung[];
	/** Everything that stops a walker, tables with their benches included. */
	solids: Solid[];
};

/** Somebody's place. `sit` is on a bench, everything else on the feet. */
export type Place = {
	x: number;
	/** What the feet stand on; who sits has the seat BENCH.high over it. */
	y: number;
	z: number;
	face: number;
	does: 'sit' | 'stand' | 'queue' | 'play' | 'draw' | 'cook' | 'steward';
	/** Its table in Hall.tables, or -1. */
	table: number;
	/** Which bench, and which place on it, counted along the table. */
	bench: -1 | 0 | 1;
	seat: number;
	/** Kept for the walker, who reaches it from here. Nobody else ever sits there. */
	free: boolean;
	from?: Pt;
	/** 0 comes first, 1 only when it is fullest: taken when rank < fullAt(hour). */
	rank: number;
	seed: number;
};
