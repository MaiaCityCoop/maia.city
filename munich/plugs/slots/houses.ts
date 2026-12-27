// The eight ways a Munich house is laid out: how far apart its windows stand, how high its rooms
// are. The map gives the outline, the height and the colour; these numbers give everything else.
import { type Look, LOOKS, type Style } from '../../engine/facades/styles';
import type { Family } from '../families';
import { ask, lend, listOf } from './alone';
import { home, plotOf } from './house';

export const houses: Family<Look> = {
	name: 'facades.house',
	version: 1,
	about: {
		family: 'houses',
		grown: 'all',
		from: 'window distance, window size, sill, storeys, free ends and depth of the panes for eight styles (engine/facades/styles.ts); every house varies them by its own seed',
		lacks:
			'oriels, cornices, dormers and awnings grow from the seed, but their measures are constants in trim.ts, oriel.ts and dormers.ts'
	},
	says: 'In: metres. Out: walls, roof, cornice, dormers and chimneys of every house of that style. The shown house stands on a plot that the seed invents; in the city the map gives the plot.',
	own: { ...LOOKS },
	limits: {
		bay: [1, 9],
		window: listOf([0.4, 8], 2),
		sill: [0, 4],
		storey: [2.2, 14],
		ground: [2.2, 14],
		end: [0, 3],
		depth: [0, 0.8]
	},
	wrong: ({ bay, window, sill, storey }) => [
		...(window[0] < bay ? [] : ['the windows are wider than their distance']),
		...(sill + window[1] < storey + 0.2 ? [] : ['the windows do not fit into a storey'])
	],
	most: { calls: 2, triangles: 12_000, mb: 3 },
	cost: (look, key) => ask(houses.show!(look, 1, key)),
	show: (look, seed, key) =>
		lend(LOOKS, key as Style, look, () => home(plotOf(key as Style, seed), seed))
};
