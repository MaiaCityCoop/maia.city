// How high each stream stands along its way, how deep it is and how much it carries. The map has
// none of this, so these numbers are our own reading: heights keep the order and the falls that
// people know (the dammed Große Isar by the museum, the steps below the Praterwehr, the drop into
// the Kleine Isar), and stay a believable way below the baked terrain beside them.
import type { Pt } from '../../city/geo';

/** x, z, height of the water, and the height just below when a weir stands here. */
export type Mark = [number, number, number, number?];
export type Course = {
	marks: Mark[];
	/** Mean depth in metres. */
	depth: number;
	/** Cubic metres a second on an ordinary day. */
	carries: number;
};

export const COURSES: Record<string, Course> = {
	Isar: {
		depth: 1.05,
		carries: 55,
		marks: [
			[-1291, 3351, -5.4],
			[-1198, 2732, -6.4],
			[-1211, 2384, -7.4],
			[-1123, 2177, -9.0],
			[-975, 1973, -10.3],
			[-828, 1831, -11.0],
			[-560, 1620, -11.7],
			[-374, 1467, -12.1],
			[-132, 1270, -12.5],
			[0, 1169, -12.7],
			[203, 1013, -13.0],
			[534, 761, -13.15],
			[735, 600, -13.25],
			[878, 395, -13.35],
			[1068, 84, -13.4, -14.4],
			[1129, 5, -14.5, -14.95],
			[1142, -9, -15.0, -15.4],
			[1155, -21, -15.45, -15.8],
			[1170, -35, -15.85, -16.2],
			[1322, -151, -16.5],
			[1467, -477, -17.2],
			[1564, -965, -18.3],
			[1708, -1278, -19.0, -19.3],
			[2002, -1778, -20.7],
			[2185, -2090, -21.5],
			[2461, -2531, -22.9],
			[2589, -2742, -23.6],
			[3045, -3492, -26]
		]
	},
	'Kleine Isar': {
		depth: 0.42,
		carries: 11,
		marks: [
			[0, 1169, -12.7],
			[150, 1104, -12.9],
			[340, 1036, -13.0, -14.5],
			[469, 1001, -14.7],
			[654, 929, -14.9],
			[791, 750, -15.1],
			[894, 536, -15.4],
			[1013, 359, -15.6],
			[1159, 216, -15.8],
			[1269, 8, -15.9, -16.1],
			[1273, -4, -16.12, -16.3],
			[1285, -40, -16.32, -16.48],
			[1322, -151, -16.5]
		]
	},
	Eisbach: {
		depth: 0.95,
		carries: 17,
		marks: [
			// At the bridge it meets the water of engine/eisbach, whose height is from photographs.
			[911, -661, -11.88],
			[911, -670, -11.91],
			[911, -676, -12.0],
			[911, -700, -12.15],
			[912, -872, -12.9],
			[1054, -950, -13.7],
			[1188, -1091, -14.5],
			[1253, -1161, -14.65, -15.3],
			[1314, -1211, -15.5],
			[1404, -1253, -15.75],
			[1553, -1364, -16.4],
			[1625, -1503, -16.7],
			[1640, -1631, -16.85, -17.5],
			[1751, -1790, -17.8],
			[1906, -1957, -18.2],
			[2019, -2145, -18.9],
			[2247, -2426, -19.8, -20.5],
			[2286, -2485, -20.6, -21.2],
			[2431, -2651, -22.2],
			[2589, -2742, -23.55]
		]
	},
	'Schwabinger Bach': {
		depth: 0.75,
		carries: 5,
		marks: [
			[639, -781, -11.5, -12.1],
			[709, -883, -12.6],
			[868, -868, -13.6],
			[904, -889, -13.75, -14.75],
			[901, -1007, -15.0],
			[895, -1309, -15.4],
			[923, -1462, -15.7],
			[898, -1621, -16.0],
			[975, -1750, -16.2],
			[1079, -1865, -16.4],
			[1080, -2030, -16.7],
			[1040, -2183, -17.0],
			[1150, -2287, -17.7],
			[1251, -2491, -18.6],
			[1363, -2629, -19.2],
			[1565, -2824, -20.4],
			[2034, -3254, -22]
		]
	},
	Oberstjägermeisterbach: {
		depth: 0.6,
		carries: 2.2,
		marks: [
			[1249, -1159, -14.65],
			[1287, -1205, -14.75, -15.4],
			[1329, -1287, -15.55],
			[1397, -1600, -16.1],
			[1401, -1886, -16.7],
			[1497, -2013, -17.9],
			[1545, -2105, -19.2],
			[1616, -2166, -19.7],
			[1736, -2451, -20.7],
			[1832, -2584, -20.8],
			[2124, -3134, -22.4],
			[3034, -4311, -25]
		]
	},
	Entenbach: {
		depth: 0.45,
		carries: 0.8,
		marks: [
			[1329, -1286, -15.55],
			[1159, -1581, -16.0],
			[1088, -1890, -16.45]
		]
	},
	Köglmühlbach: {
		depth: 0.5,
		carries: 1.4,
		marks: [
			[530, -439, -9.3],
			[582, -600, -10.8],
			[623, -747, -11.2, -11.6]
		]
	}
};

/** The rest: narrow mill streams and brooks a metre below their banks. */
export const PLAIN = { depth: 0.55, carries: 1.6, below: 1.0 };

/** Where a part of a stream differs from the whole: a point, how far it reaches, its mean depth. */
export const DEEP: { near: Pt; reach: number; depth: number }[] = [
	// The Große Isar is dammed from the Praterwehr up to the museum's southern tip.
	{ near: [480, 805], reach: 230, depth: 2.6 },
	{ near: [760, 560], reach: 260, depth: 3 },
	{ near: [980, 220], reach: 190, depth: 3.2 }
];

/** Lakes and ponds: a point inside, the height of the water, how deep the middle is. */
export const LAKES: { name: string; at: Pt; level: number; depth: number }[] = [
	{ name: 'Kleinhesseloher See', at: [1450, -2450], level: -20.5, depth: 2.1 }
];

/** Stretches between upright walls that the map does not draw: metres down from its beginning. */
export const WALLED: Record<string, [number, number]> = { Eisbach: [0, 62] };
/** Mapped as streams, but they run in pipes under the Prinzregentenstraße. */
export const PIPED = ['Stadtsägmühlbach', 'Stadtmühlbach'];
