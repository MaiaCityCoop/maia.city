// The stadium's own frame: metres from the middle of the pitch, x along it to the east-south-east,
// z across it towards the main stand, y over the grass. The map gives the four corners of the pitch;
// its middle, its size and its turn follow from them.
//
// Headings are counted as in the people's code: 0 looks along -z, clockwise seen from above, so
// a quarter turn looks along +x. In the city a heading is turned on by TURN.
import type { Pt } from '../../../city/geo';

/**
 * The middle of the pitch in the city, and its height over Marienplatz: that of Grünwalder Straße
 * beside it, as the baked land has it since Giesing is on the map.
 */
export const CENTRE: Pt = [-76.7, 2936.13];
/** Radians by which the long axis of the pitch is turned from east to the south: 17.35 degrees. */
export const TURN = 0.30288;
export const LEVEL = 12.4;

const [C, S] = [Math.cos(TURN), Math.sin(TURN)];

/** From the stadium into the city, and back. */
export const toCity = (x: number, z: number): Pt => [
	CENTRE[0] + x * C - z * S,
	CENTRE[1] + x * S + z * C
];
export const toStadium = (x: number, z: number): Pt => {
	const [dx, dz] = [x - CENTRE[0], z - CENTRE[1]];
	return [dx * C + dz * S, dz * C - dx * S];
};
/** The way a heading of the stadium looks, and the heading of a way. */
export const looks = (heading: number): Pt => [Math.sin(heading), -Math.cos(heading)];
export const headingOf = (x: number, z: number): number => Math.atan2(x, -z);

export const IN = Math.PI / 2;

/** Playing field, goals and lines by the rules of the game; the map measures 104.8 by 67.5 m. */
export const PITCH = {
	long: 105,
	wide: 68,
	/** Width of a line, radius of the centre circle and of the arcs at the corners. */
	line: 0.12,
	circle: 9.15,
	corner: 1,
	/** Penalty area, goal area, spot: depth from the goal line and width. */
	box: { deep: 16.5, wide: 40.32 },
	small: { deep: 5.5, wide: 18.32 },
	spot: 11,
	goal: { wide: 7.32, high: 2.44, post: 0.12, deep: 2, flare: 0.8 },
	flag: 1.5,
	/** The mown grass goes on around the lines: to the fence, by the map. */
	grass: { minX: -67.4, maxX: 59.9, minZ: -40.3, maxZ: 41 },
	/** Light and dark stripes across the pitch, one mower wide (estimated). */
	stripe: 5.25
} as const;

/**
 * The land round the stadium: a level plateau on the high bank of the Isar, and the wooded slope
 * right behind the west curve. In the city the slope is the baked land's; here is its rim, which is
 * the edge of the map's wood, and its fall for the page that shows the stadium alone.
 */
export const LAND = {
	/** The rim of the slope: a little behind the west curve. */
	rim: [
		[-46, -76],
		[-72, -70],
		[-86, -58],
		[-94, -42],
		[-98, -20],
		[-99, 8],
		[-98, 34],
		[-103, 58],
		[-106, 84]
	],
	/** Metres down for every metre outwards, and the foot of it. */
	fall: 0.28,
	foot: -15
} as const;
