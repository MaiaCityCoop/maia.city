// Where things are at the two best loved places of the English Garden, in metres from Marienplatz:
// the beer garden round the Chinese Tower and the ways up the hill of the Monopteros. Ways, huts,
// playgrounds and the edge of the wood are the open map's; pure numbers, so a gate can ask them.
import type { Pt } from '../../city/geo';
import { HILL } from '../riverside/hill';
import { CLIMBS, toLine } from './hill/ways';

export { type Climb, CLIMBS, toLine } from './hill/ways';

export const TOWER = { x: 1235.5, z: -1685.9, r: 9.6 } as const;
export const CAROUSEL = { x: 1277.1, z: -1766.1, r: 6.9 } as const;
/** The middle of the tables; numbers in shaders are counted from here. */
export const MIDDLE: Pt = [1262, -1692];

/** The trodden gravel between the wood, the restaurant and the drive in the east. */
export const GRAVEL: readonly Pt[] = [
	[1213, -1706],
	[1211.5, -1669],
	[1214, -1640],
	[1221, -1631],
	[1241, -1632.5],
	[1257, -1637.5],
	[1277, -1641.5],
	[1293, -1642.5],
	[1310, -1645],
	[1314, -1663],
	[1326, -1672],
	[1329, -1688],
	[1314, -1685.5],
	[1305.5, -1688],
	[1303.5, -1739],
	[1300, -1750],
	[1287, -1768],
	[1282, -1774],
	[1262, -1768],
	[1255, -1762],
	[1253, -1744],
	[1243.5, -1724],
	[1230, -1715.5],
	[1222.5, -1723],
	[1215, -1722]
];

/** Where tables stand: the gravel without its rim, the playgrounds and the way to the carousel. */
export const LAID: readonly Pt[] = [
	[1214.5, -1703],
	[1213.5, -1669],
	[1215.5, -1642],
	[1222, -1633.5],
	[1241, -1635],
	[1257, -1640],
	[1276, -1643.5],
	[1310, -1646],
	[1313, -1664],
	[1324, -1673.5],
	[1326, -1684.5],
	[1314, -1683.5],
	[1303.5, -1686.5],
	[1301.5, -1738.5],
	[1254, -1738.5],
	[1244.5, -1722],
	[1230, -1713.5],
	[1222.5, -1720],
	[1216.5, -1719]
];

/** Ways kept free between the tables, each with its width. */
export const WAYS: readonly { line: readonly Pt[]; wide: number }[] = [
	{
		wide: 3.4,
		line: [
			[1211, -1622],
			[1211.7, -1633.6],
			[1215.1, -1667.7],
			[1216.5, -1698.3],
			[1217.7, -1707.8],
			[1218.7, -1723.3]
		]
	},
	{
		wide: 3.2,
		line: [
			[1215.1, -1667.7],
			[1228.7, -1668.9],
			[1245.8, -1670.3],
			[1252.1, -1670.5],
			[1275.4, -1673.6],
			[1289.4, -1675.3],
			[1314.8, -1683.3],
			[1330.5, -1691.1]
		]
	},
	{
		wide: 2.6,
		line: [
			[1216.5, -1698.3],
			[1224.1, -1698.2],
			[1232.2, -1698.7],
			[1239.9, -1698.2],
			[1246.9, -1696.9]
		]
	},
	{
		wide: 2.4,
		line: [
			[1245.8, -1670.3],
			[1245.9, -1674.4],
			[1246.9, -1696.9],
			[1252.4, -1703.5],
			[1249.6, -1739],
			[1241.7, -1757.6]
		]
	},
	{
		wide: 2.4,
		line: [
			[1257.6, -1636.3],
			[1252.6, -1652.4],
			[1248.3, -1664.4],
			[1245.8, -1670.3]
		]
	},
	{
		wide: 2,
		line: [
			[1228.7, -1668.9],
			[1231.5, -1655.9],
			[1232.7, -1651.7],
			[1240, -1630.2]
		]
	},
	{
		wide: 3,
		line: [
			[1275.4, -1673.6],
			[1276.2, -1663.5],
			[1276.7, -1650.4],
			[1277.2, -1640.2]
		]
	},
	{
		wide: 3,
		line: [
			[1289.4, -1675.3],
			[1292.6, -1646],
			[1292.9, -1641]
		]
	}
];

/** The kitchens and stalls. Each stands where the map has a plain body, which has to go for it. */
export type Hut = {
	x: number;
	z: number;
	/** Half its length and half its depth, and the direction of the length, clockwise from east. */
	long: number;
	deep: number;
	turn: number;
	/** Metres to the eaves and to the ridge. */
	eaves: number;
	ridge: number;
	kind: 'hall' | 'stall' | 'kiosk';
	/** Which long sides sell: towards +deep, towards -deep. */
	sells: readonly (1 | -1)[];
};
const QUARTER = Math.PI / 2;
export const HUTS: readonly Hut[] = [
	{
		...{ x: 1283.7, z: -1653.3, long: 9.4, deep: 5.9, turn: QUARTER + 0.08 },
		...{ eaves: 3.3, ridge: 6.8, kind: 'hall', sells: [1, -1] }
	},
	{
		...{ x: 1294.2, z: -1701.3, long: 9.4, deep: 5.4, turn: QUARTER },
		...{ eaves: 3.3, ridge: 6.8, kind: 'hall', sells: [1, -1] }
	},
	{
		...{ x: 1273.9, z: -1644.5, long: 4.1, deep: 1.8, turn: QUARTER },
		...{ eaves: 2.85, ridge: 4.3, kind: 'stall', sells: [1] }
	},
	{
		...{ x: 1273, z: -1659.7, long: 5.1, deep: 1.85, turn: QUARTER + 0.03 },
		...{ eaves: 2.85, ridge: 4.3, kind: 'stall', sells: [1] }
	},
	{
		...{ x: 1282.5, z: -1667.6, long: 5.3, deep: 2.45, turn: -0.06 },
		...{ eaves: 2.85, ridge: 4.6, kind: 'stall', sells: [-1] }
	},
	{
		...{ x: 1300.5, z: -1652, long: 5.95, deep: 3.2, turn: 0.02 },
		...{ eaves: 2.85, ridge: 5, kind: 'stall', sells: [-1] }
	},
	{
		...{ x: 1205.4, z: -1686.6, long: 2.45, deep: 2.7, turn: 0.1 },
		...{ eaves: 2.85, ridge: 4.8, kind: 'kiosk', sells: [1, -1] }
	}
];

export function inside(ring: readonly Pt[], x: number, z: number): boolean {
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const a = ring[i]!;
		const b = ring[j]!;
		if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0])
			hit = !hit;
	}
	return hit;
}

/** Metres from a point to a hut's wall, 0 inside. */
export function toHut(h: Hut, x: number, z: number): number {
	const [dx, dz] = [x - h.x, z - h.z];
	const [c, s] = [Math.cos(h.turn), Math.sin(h.turn)];
	const [u, v] = [Math.abs(dx * c + dz * s), Math.abs(-dx * s + dz * c)];
	return Math.hypot(Math.max(u - h.long, 0), Math.max(v - h.deep, 0));
}

const EDGE: readonly Pt[] = [...GRAVEL, GRAVEL[0]!];
/** How far inside the gravel's edge a point is; negative outside. */
export function onGravel(x: number, z: number): number {
	const off = toLine(EDGE, x, z);
	return inside(GRAVEL, x, z) ? off : -off;
}

/** The paved ring round the temple: its middle line and its width. */
export const RING = { r: 7.35, wide: 2.3 } as const;

const reaches = CLIMBS.map(({ line }) => {
	const [xs, zs] = [line.map((p) => p[0]), line.map((p) => p[1])];
	return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const;
});

/** Metres to the edge of the nearest way on the hill; negative on it. */
export function toClimb(x: number, z: number): number {
	const far = Math.hypot(x - HILL.at[0], z - HILL.at[1]);
	let least = Math.abs(far - RING.r) - RING.wide / 2;
	if (far > 75) return least;
	CLIMBS.forEach(({ line, wide }, i) => {
		const [x0, x1, z0, z1] = reaches[i]!;
		if (x < x0 - 3 || x > x1 + 3 || z < z0 - 3 || z > z1 + 3) return;
		least = Math.min(least, toLine(line, x, z) - wide / 2);
	});
	return least;
}

/**
 * Where no blade of the meadow may grow: on the garden's gravel and on the ways up the hill. The
 * grass reaches a hand's breadth or two over the edge, where the stones thin out.
 */
export function trodden(x: number, z: number): boolean {
	if (x < 1090 || x > 1332 || z > -1340 || z < -1776) return false;
	if (z > -1450) return toClimb(x, z) < -0.2;
	return onGravel(x, z) > 0.7;
}
