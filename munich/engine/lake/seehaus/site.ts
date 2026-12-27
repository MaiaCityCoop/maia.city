// Where things are at the Seehaus: its house, its terrace and the edges of the beer
// garden. The house and the paths come from the map (place.ts); how the house is built up is read
// from photographs taken across the lake.
import type { Pt } from '../../../city/geo';
import { BUILDINGS, groundAt, SHORE } from '../place';

/** The mapped footprint of the house, and of the three huts that stand among the tables. */
export const HOUSE_RING = BUILDINGS.find((b) => b.name.startsWith('Seehaus'))!.ring;

export type Hut = { x: number; z: number; wide: number; deep: number; name: string };
/** Middle and size of the mapped huts: the big stall, the drinks and the sweets. */
export const HUTS: readonly Hut[] = [
	{ name: 'kitchen', x: 1699.5, z: -2530.6, wide: 10.3, deep: 9.4 },
	{ name: 'beer', x: 1687.8, z: -2525, wide: 5.8, deep: 3.2 },
	{ name: 'pretzels', x: 1680.5, z: -2530.2, wide: 5, deep: 3.5 }
];

/** One roofed block of the house: from the map its four sides, from photographs its roof. */
export type Block = {
	name: string;
	x0: number;
	z0: number;
	x1: number;
	z1: number;
	/** Metres over the block's own floor: the eaves, and how far the roof climbs from there. */
	eaves: number;
	climb: number;
	/** The flat top of the roof as a share of the block, along x and along z. */
	top: [number, number];
	/** Height of its floor, if it is not the house's. */
	base?: number;
};
export const BLOCKS: readonly Block[] = [
	{
		name: 'lake pavilion',
		...{ x0: 1669.7, z0: -2593.4, x1: 1684, z1: -2579.4 },
		...{ eaves: 3.4, climb: 5.6, top: [0.12, 0.28] }
	},
	{
		name: 'hall',
		...{ x0: 1689.5, z0: -2590.5, x1: 1707.3, z1: -2562.5 },
		// Its ridge is some fourteen metres up, measured in a photograph against people at the bank.
		...{ eaves: 3.4, climb: 10.4, top: [0.06, 0.52] }
	},
	{
		name: 'garden pavilion',
		...{ x0: 1682.5, z0: -2550.1, x1: 1696.4, z1: -2537.4 },
		...{ eaves: 3.1, climb: 4.6, top: [0.3, 0.3] }
	},
	{
		name: 'east pavilion',
		...{ x0: 1698.6, z0: -2556.7, x1: 1712.2, z1: -2543.5 },
		...{ eaves: 3.1, climb: 4.6, top: [0.3, 0.3] }
	}
];
/** The low, flat-roofed ways between the blocks. */
export const LINKS: readonly { x0: number; z0: number; x1: number; z1: number }[] = [
	{ x0: 1684, z0: -2586.5, x1: 1689.5, z1: -2579.5 },
	{ x0: 1701, z0: -2562.6, x1: 1705, z1: -2556.6 },
	{ x0: 1696.4, z0: -2556.5, x1: 1698.6, z1: -2545.1 },
	{ x0: 1707.3, z0: -2581.8, x1: 1710.6, z1: -2577.9 }
];

/** The house stands on one level, a step over the gravel on the side of the lake. */
export const FLOOR =
	BLOCKS.reduce((sum, b) => sum + groundAt(b.x0, (b.z0 + b.z1) / 2), 0) / BLOCKS.length + 0.16;

export const baseOf = (b: Block): number => b.base ?? FLOOR;

/** The terrace in the bay of the house: slabs, tables with cloths, large umbrellas. */
export const TERRACE: readonly Pt[] = [
	[1671.5, -2578.9],
	[1689.4, -2578.9],
	[1689.4, -2563],
	[1689.4, -2551],
	[1682.2, -2551],
	[1682.2, -2556],
	[1671.5, -2562]
];

/** Runs along the bank between two heights of z, `off` metres from the water, from north to south. */
export function bankLine(from: number, to: number, off: number, step = 1): Pt[] {
	const line = SHORE.filter(([x, z]) => x > 1636 && x < 1690 && z >= from - 2 && z <= to + 2);
	line.sort((a, b) => a[1] - b[1]);
	const out: Pt[] = [];
	for (let z = from; z <= to + 1e-6; z += step) {
		const i = Math.max(
			line.findIndex((p) => p[1] >= z),
			1
		);
		const [a, b] = [line[i - 1]!, line[i]!];
		const t = Math.min(Math.max((z - a[1]) / (b[1] - a[1] || 1), 0), 1);
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const long = Math.hypot(dx, dz) || 1;
		// Land lies to the east of this bank.
		out.push([a[0] + dx * t + (dz / long) * off, a[1] + dz * t - (dx / long) * off]);
	}
	return out;
}
/** The beer garden meets the water from the terrace down to the wood in the south. */
export const FRONT = { from: -2577, to: -2507 } as const;
