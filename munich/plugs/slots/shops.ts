// The ground floor of a shopping street: piers, panes over a low base, goods on show, the name on
// a board. The shader draws it (engine/facades/glsl/shop.ts), so its measures are dials in a text.
import { SHOP } from '../../engine/facades/glsl/shop';
import type { Family } from '../families';
import { ask } from './alone';
import { readDials, swapped, turnDials } from './dials';
import { faces, home, plotOf } from './house';

const DIALS = {
	/** Metres from pier to pier, and how much more the houses vary it by. */
	unit: 'floor((len - 0.6) / (',
	vary: ' + house.x * ',
	/** The base under the pane, the wall over it, and how deep the pane sits. */
	base: 'abs(p.x) < 0.62 ? 0.04 : ',
	over: 'float top = ground - ',
	deep: 'vec2 q = p + fRay * ',
	/** Metres between the metal bars. */
	bars: 'floor(hx * 2.0 / ',
	/** Hours at which the lights go on and off. */
	opens: 'float trade = step(',
	closes: 'step(hour, ',
	/** Half the height of the board. */
	board: 'vec2(hx + 0.1, ',
	/** Share of the figures in a window that wear a skirt rather than trousers. */
	skirts: 'float skirt = t.y > '
} as const;
type Shop = Record<keyof typeof DIALS, number>;

export const shops: Family<Shop> = {
	name: 'facades.shop',
	version: 1,
	about: {
		family: 'shop fronts',
		grown: 'all',
		from: 'unit width, base, board, bars, depth and opening hours (engine/facades/glsl/shop.ts); goods, stone and colours from the seed',
		lacks:
			'the letters of the 32 names are drawn with the browser’s own typeface; the numbers are written into the GLSL text'
	},
	says: 'In: metres and hours. Out: the ground floor of every house whose street sells. Shown on a rich house with shops.',
	own: { arcade: readDials(SHOP, DIALS) },
	limits: {
		unit: [1.5, 9],
		vary: [0, 4],
		base: [0, 1.2],
		over: [0.4, 2.5],
		deep: [0, 0.8],
		bars: [0.3, 5],
		opens: [0, 24],
		closes: [0, 24],
		board: [0.05, 0.6],
		skirts: [0, 1]
	},
	most: { calls: 2, triangles: 12_000, mb: 3 },
	cost: (row, key) => ask(shops.show!(row, 1, key)),
	show(row, seed) {
		const skin = faces(swapped(SHOP, turnDials(SHOP, DIALS, row)));
		return home({ ...plotOf('rich', seed), shops: true, storeys: 1 }, seed, skin, row);
	}
};
