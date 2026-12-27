// What tells people where they are: station signs, the map, the poster column, traffic lights.
import { thing, type ThingKind } from '../../engine/people/catalog';
import { chance } from '../../engine/plants/species';
import type { Family } from '../families';
import { ask } from './alone';
import { rowOf, SIGNS } from './furniture';
import { put } from './street';

export type Sign = {
	/** For traffic lights: seconds their round is shifted by. For a column: which posters hang. */
	round: number;
	fine: number;
	seen: number;
};

export const signs: Family<Sign> = {
	name: 'street.sign',
	version: 1,
	about: {
		family: 'signs',
		grown: 'all',
		from: 'letters built from bars, posters and lenses in the shader (engine/people/models/street.ts, crossing.ts, thing-glsl.ts); posters and the round of a traffic light from the seed',
		lacks:
			'street names, shop names and the boards of trams, buses and trains are written on a canvas with the browser’s own typeface (facades/textures.ts, traffic/look/paper.ts, under/trains/sheet.ts), so they look different on every computer'
	},
	says: 'In: seconds and metres. Out: one thing in the table of all furniture. Posters are blocks and lines that stand for words, never a real advertisement.',
	own: Object.fromEntries(
		SIGNS.map((kind) => {
			const { fine, seen } = rowOf(kind);
			return [kind, { round: -1, fine, seen }];
		})
	),
	limits: { round: [-1, 80], fine: [2, 100], seen: [10, 2000] },
	most: { calls: 2, triangles: 12_000, mb: 2 },
	cost: (row, key) => ask(signs.show!(row, 1, key)),
	show: ({ round }, seed, key) =>
		put([
			thing(key as ThingKind, 0, 0, {
				heading: Math.PI,
				extra: round < 0 ? Math.floor(chance(seed, 8) * 80) : round
			})
		])
};
