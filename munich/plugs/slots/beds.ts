// What the city's gardeners plant into squares and parterres, season by season.
import type { Family } from '../families';
import { chance } from '../../engine/plants/species';
import { ask } from './alone';
import { bed, plotOf } from './grove';

export type Planting = { ribbon: string; tall: number; long: number; wide: number };

export const beds: Family<Planting> = {
	name: 'plants.bed',
	version: 1,
	about: {
		family: 'beds',
		grown: 'all',
		from: 'outline, height and whether it is a full bed or a ribbon along a lawn (engine/plants/beds.ts); tulips, begonias and chrysanthemums by the season',
		lacks:
			'the six colours of each season stand in PETALS in engine/plants/bedding.ts, which is not exported, so they have no slider yet'
	},
	says: 'In: metres, and whether flowers fill the plot or run around it as a ribbon. Out: earth, leaves and blossoms, with tufts near the eye.',
	own: {
		flowers: { ribbon: 'no', tall: 0.3, long: 5, wide: 2.4 },
		parterre: { ribbon: 'yes', tall: 0.25, long: 9, wide: 7 }
	},
	limits: {
		ribbon: { words: ['yes', 'no'] },
		tall: [0.05, 1],
		long: [1, 30],
		wide: [1, 30]
	},
	// A ribbon runs 0.75 to 1.85 m inside the edge, so a narrower lawn has no room for one.
	wrong: ({ ribbon, long, wide }) =>
		ribbon === 'yes' && Math.min(long, wide) < 4 ? ['a ribbon needs a lawn of 4 m'] : [],
	most: { calls: 3, triangles: 60_000, mb: 3 },
	cost: (thing, key) => ask(beds.show!(thing, 1, key)),
	show: ({ ribbon, tall, long, wide }, seed) =>
		bed([
			{
				kind: ribbon === 'yes' ? 'parterre' : 'flowers',
				tall,
				ring: plotOf(long + (chance(seed, 1) - 0.5) * 0.3, wide + (chance(seed, 2) - 0.5) * 0.3)
			}
		])
};
