// The trees of the beer garden and around the house, which the map does not know. They are the tops
// found in the canopy height map of 2020 (one metre a pixel, measured from space), so their places
// and heights are measured; their kind is chosen, with the lime at the edge from a photograph.
// Plain data without imports, so that place.ts can take them into its list.
import type { Species } from '../../plants/species';
import type { LakeTree } from '../place';

const tree = (kind: Species, x: number, z: number, tall: number, wide: number): LakeTree => ({
	...{ x, z, kind, tall, wide },
	known: false
});

/** The roof of leaves over the tables: old chestnuts seven to eight metres apart, a lime or two. */
export const GARDEN_TREES: readonly LakeTree[] = [
	tree('chestnut', 1674.1, -2526.4, 15, 10.6),
	tree('chestnut', 1688.6, -2519.8, 19, 12.4),
	tree('chestnut', 1697, -2520.6, 18, 11.8),
	tree('lime', 1706.3, -2523.6, 17, 9.8),
	tree('chestnut', 1664.9, -2520.4, 18.5, 12.2),
	tree('chestnut', 1672.7, -2518.6, 19.5, 12.4),
	tree('chestnut', 1680.6, -2521.4, 20, 13),
	tree('chestnut', 1703.9, -2516.2, 19, 11.6),
	tree('lime', 1711, -2518.2, 17, 9.4),
	tree('chestnut', 1660.6, -2512.4, 18, 11.8),
	tree('chestnut', 1668.6, -2511.2, 21, 12.8),
	tree('chestnut', 1677, -2512.4, 21, 12.6),
	tree('chestnut', 1685.6, -2511.6, 18.5, 12.2),
	tree('chestnut', 1694, -2512.2, 19, 12)
];

/** The trees around the house that the map does not know. */
export const HOUSE_TREES: readonly LakeTree[] = [
	tree('lime', 1674.2, -2567.6, 16, 11.4),
	tree('lime', 1673.4, -2550.4, 8.5, 6.4),
	tree('maple', 1690.4, -2553.6, 13, 7.2),
	tree('chestnut', 1714.2, -2543.2, 13, 8.4),
	tree('lime', 1722, -2566.4, 17, 9.8),
	tree('maple', 1730.4, -2549.2, 17, 10.4),
	tree('maple', 1731, -2541.4, 18, 10.4),
	tree('lime', 1731, -2572.4, 17.5, 10),
	tree('maple', 1672.2, -2598.4, 20, 11.6),
	tree('lime', 1687.4, -2602.8, 21, 11.4),
	tree('maple', 1695.2, -2608.8, 21, 12),
	tree('lime', 1701.2, -2601.6, 19, 10),
	tree('maple', 1713, -2590.8, 17.5, 10.6),
	tree('maple', 1719, -2597, 18, 10.4),
	tree('lime', 1732.6, -2587.4, 17.6, 10),
	tree('maple', 1693.4, -2615.6, 16.5, 10)
];
export const SEEHAUS_TREES: readonly LakeTree[] = [...GARDEN_TREES, ...HOUSE_TREES];
