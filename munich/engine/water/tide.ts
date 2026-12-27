// What season and weather do to the water: high and brown after a storm, low in late summer, green
// with melting snow in spring, ice along the edges in frost. Everything follows from the frame's
// air, so the same second of a film always finds the same river.
import type { Air } from '../part';

/** One wave train: how it turns with x and z, where it stands right now, how high it is. */
export type Swell = [number, number, number, number];

export type Tide = {
	/** Metres the Isar stands above (+) or below (-) an ordinary day. Streams take a fifth of it. */
	rise: number;
	/** 0 clear, 1 the colour of milky coffee. */
	brown: number;
	/** 0 none, 1 plates of ice a few metres out from every quiet shore. */
	ice: number;
	/** 0 none, 1 the lake is dotted with fallen leaves. */
	leaves: number;
	/** Metres a second, east and south. */
	windX: number;
	windZ: number;
	/** Waves the wind makes on still water, and the slow heave of a river. */
	lake: Swell[];
	river: Swell[];
};

/** Wave trains of still water: metres from crest to crest, degrees off the wind, share. */
const LAKE = [
	[2.6, 0, 1],
	[1.9, 28, 0.8],
	[1.35, -34, 0.7],
	[0.9, 12, 0.5]
] as const;
/** Heaps of water over a rough bed: size, direction, turns a second, share. */
const RIVER = [
	[4.7, 20, 0.31, 1],
	[3.4, 95, 0.43, 0.9],
	[2.6, 160, 0.57, 0.8],
	[1.9, 60, 0.71, 0.55],
	[1.5, 130, 0.9, 0.4]
] as const;
const G = 9.81;
const TURN = Math.PI * 2;

export const calm = (): Tide => ({
	rise: 0,
	brown: 0,
	ice: 0,
	leaves: 0,
	windX: 0,
	windZ: 0,
	lake: LAKE.map(() => [0, 0, 0, 0]),
	river: RIVER.map(() => [0, 0, 0, 0])
});

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const SEASON = { spring: 0.16, summer: 0, autumn: -0.14, winter: -0.18 } as const;

/** Writes the water's state for this air and second into `out`. */
export function tideAt(out: Tide, air: Air, time: number): Tide {
	const flood = smooth(0.6, 1, air.rain);
	out.rise = SEASON[air.season] + 0.16 * Math.min(air.rain / 0.6, 1) + 0.75 * flood;
	out.brown = 0.22 * Math.min(air.rain / 0.6, 1) + 0.78 * flood;
	out.ice = air.season === 'winter' ? Math.min(0.35 + air.snow, 1) * (1 - air.wet) : 0;
	out.leaves = air.season === 'autumn' ? 1 : 0;
	out.windX = air.windTo[0] * air.wind;
	out.windZ = air.windTo[1] * air.wind;
	// Between trees and houses the wind on the water is a good deal weaker than over the roofs.
	const high = Math.min(0.0016 * air.wind ** 1.45, 0.06) * (1 - out.ice * 0.7);
	const to = Math.atan2(air.windTo[1], air.windTo[0]);
	LAKE.forEach(([long, off, share], i) => {
		const k = TURN / long;
		const way = to + (off * Math.PI) / 180;
		const at = out.lake[i]!;
		at[0] = Math.cos(way) * k;
		at[1] = Math.sin(way) * k;
		at[2] = -((Math.sqrt(G * k) * time) % TURN);
		at[3] = high * share;
	});
	RIVER.forEach(([long, way, turns, share], i) => {
		const k = TURN / long;
		const at = out.river[i]!;
		at[0] = Math.cos((way * Math.PI) / 180) * k;
		at[1] = Math.sin((way * Math.PI) / 180) * k;
		at[2] = (turns * TURN * time) % TURN;
		at[3] = 0.055 * share;
	});
	return out;
}

/** The height of a set of wave trains at a place. */
export function heave(swells: readonly Swell[], x: number, z: number): number {
	let sum = 0;
	for (let i = 0; i < swells.length; i++) {
		const s = swells[i]!;
		sum += s[3] * Math.sin(s[0] * x + s[1] * z + s[2]);
	}
	return sum;
}

export const SWELLS = { lake: LAKE.length, river: RIVER.length } as const;
