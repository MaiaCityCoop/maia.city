// Clipped hedges along paths and around beds. The free-standing bush is one of the trees' kinds.
import type { Family } from '../families';
import { ask } from './alone';
import { bed, plotOf } from './grove';
import { chance } from '../../engine/plants/species';

export type Hedge = { tall: number; wide: number; long: number };

export const shrubs: Family<Hedge> = {
	name: 'plants.hedge',
	version: 1,
	about: {
		family: 'shrubs',
		grown: 'all',
		from: 'height, width and outline of a plot, twigs on it from the place (engine/plants/beds.ts); the bush grows like a tree, see trees.species.bush and trees.species.clipped',
		lacks:
			'how dense its twigs stand is a constant in beds.ts; its colour is the same in all four seasons'
	},
	says: 'In: metres. Out: a clipped body with twigs that stand on it near the eye. In the city the map gives outline and height of each hedge; these rows are the usual sizes.',
	own: {
		low: { tall: 0.4, wide: 0.5, long: 4 },
		waist: { tall: 1, wide: 0.7, long: 4 },
		screen: { tall: 1.9, wide: 0.9, long: 5 }
	},
	limits: { tall: [0.15, 4], wide: [0.25, 4], long: [0.5, 30] },
	most: { calls: 3, triangles: 60_000, mb: 3 },
	cost: (thing, key) => ask(shrubs.show!(thing, 1, key)),
	// No two gardeners cut alike: the seed moves the ends by a hand's breadth.
	show: ({ tall, wide, long }, seed) =>
		bed([{ kind: 'hedge', tall, ring: plotOf(long + (chance(seed, 1) - 0.5) * 0.4, wide) }])
};
