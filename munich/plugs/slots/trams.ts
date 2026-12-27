// A whole tram: the sections the city couples, in their order. The measures of a section still
// stand in engine/traffic/models/tram.ts.
import { LAMP } from '../../engine/traffic/look/material';
import { type Section, tramSection } from '../../engine/traffic/models/tram';
import { TRAM } from '../../engine/traffic/sim/kinds';
import type { Family } from '../families';
import type { Limits } from '../limits';
import { ask, listOf } from './alone';
import { standing, TRAMS } from './wheels';

export type Tram = {
	/** From front to rear. */
	sections: Section[];
	board: number;
	fine: number;
};
const SECTIONS: readonly Section[] = ['head', 'middle', 'power', 'tail'];
const limits: Limits = {
	sections: listOf({ words: SECTIONS }, 2, 7),
	board: [-1, TRAMS.length - 1],
	fine: [0, 2]
};

export const trams: Family<Tram> = {
	name: 'traffic.tram',
	version: 1,
	about: {
		family: 'trams',
		grown: 'all',
		from: 'width, height, gauge, bogies, window line, face curve and doors of four kinds of section (engine/traffic/models/tram.ts), coupled by a list of words',
		lacks:
			'the measures of a section are constants in tram.ts; line and goal are written with the browser’s own typeface'
	},
	says: 'In: the sections from front to rear, a head first and a tail last, and the board; -1 lets the seed choose. Out: one body a section in the batch of all vehicles.',
	own: {
		short: { sections: ['head', 'power', 'tail'], board: -1, fine: 0 },
		long: { sections: ['head', 'power', 'middle', 'tail'], board: -1, fine: 0 }
	},
	limits,
	wrong: ({ sections, board, fine }) => [
		...(sections[0] === 'head' && sections.at(-1) === 'tail' ? [] : ['no head first or tail last']),
		...([board, fine].every(Number.isInteger) ? [] : ['board and fine are whole numbers'])
	],
	most: { calls: 1, triangles: 70_000, mb: 6 },
	cost: (thing, key) => ask(trams.show!(thing, 1, key)),
	show: ({ sections, board, fine }, seed) =>
		standing(
			sections.map((kind, i) => ({
				shape: tramSection(kind, fine as 0 | 1 | 2).build(38),
				ahead: ((sections.length - 1) / 2 - i) * TRAM.section,
				back: kind === 'tail',
				colour: 0xffffff,
				dark: LAMP.low | LAMP.cabin,
				board: board < 0 ? seed % TRAMS.length : board
			})),
			seed
		)
};
