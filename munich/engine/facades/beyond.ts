// What the far suburbs and the painted land around them must agree on: where houses end, where the
// city stays green, and how the land falls to the north.
import { WORLD } from '../../city/geo';

/** How far from the middle houses still stand, in metres; behind them the painted land takes over. */
export const EDGE = 6800;
/** The land falls to the north, four metres in a kilometre; walls reach this far into it. */
export const SUNK = 12;
export const FALL = 0.0039;
export const groundAt = (z: number) => Math.min(Math.max(z, WORLD.minZ), WORLD.maxZ) * FALL - SUNK;

/** Rivers, woods and parks without houses: a line and how far it reaches to both sides. */
export const GREEN: readonly (readonly [number, number, number, number, number])[] = [
	// English Garden and Isar to the north, the Isar's meadows to the south.
	[1800, -2400, 4300, -6900, 620],
	[-1000, 2200, -2700, 6800, 330],
	// Olympic park, Nymphenburg's park, the Westpark, the Ostpark.
	[-2300, -4100, -1500, -3800, 620],
	[-5600, -2100, -4600, -2000, 640],
	[-3900, 2000, -3000, 1700, 330],
	[4900, 2600, 5300, 2900, 380],
	// The railway to the west.
	[-2800, -350, -6800, -600, 210]
];
