// Benches, bins, tables, stalls: everything of the catalogue that is neither a lamp nor a sign.
import { CATALOG, KINDS, thing, type ThingKind } from '../../engine/people/catalog';
import { chance } from '../../engine/plants/species';
import type { Family } from '../families';
import type { Limits } from '../limits';
import { ask, listOf, read } from './alone';
import { put } from './street';

export type Piece = {
	/** Its cloth or paint, one of these by the seed; white leaves the model its own colours. */
	tints: string[];
	trims: string[];
	/** Stretches it along its own width. */
	long: number;
	/** Metres up to which the fine model is drawn, and up to which it is drawn at all. */
	fine: number;
	seen: number;
	summer: string;
};

/** What engine/people/plan paints them with; those lists are not exported (kerbside, squares). */
const TINTS: Partial<Record<ThingKind, Partial<Piece>>> = {
	bike: { tints: ['#1b1c1e', '#7a1f1f', '#1f3f6e', '#2c5a44', '#d8d5cc', '#b5642a'] },
	parasol: { tints: ['#eee7d6', '#c9b48a', '#7d2c2a', '#2f5a46', '#d9d4c8'], summer: 'yes' },
	counter: {
		tints: ['#2f6b45', '#a83a32', '#2c5f8a', '#c98b2b', '#6b3a4e', '#3d6f6a'],
		trims: ['#f0ead9', '#e9e4d4']
	}
};
export const LAMPS = ['mast', 'candelabra', 'cluster', 'hung'] as const;
export const SIGNS = ['signU', 'signS', 'signH', 'info', 'column', 'signal', 'signalArm'] as const;
const isOther = (kind: ThingKind) => ![...LAMPS, ...SIGNS].includes(kind as 'mast');

export const rowOf = (kind: ThingKind): Piece => ({
	...{ tints: ['#ffffff'], trims: ['#ffffff'], long: 1, summer: 'no' },
	...{ fine: CATALOG[kind].fine, seen: CATALOG[kind].seen },
	...TINTS[kind]
});
export const LIMITS: Limits = {
	tints: listOf('colour', 1, 12),
	trims: listOf('colour', 1, 12),
	long: [0.3, 40],
	fine: [1, 100],
	seen: [10, 2000],
	summer: { words: ['yes', 'no'] }
};
export const of = <T>(list: readonly T[], seed: number, n: number): T =>
	list[Math.floor(chance(seed, n) * list.length)]!;

export const furniture: Family<Piece> = {
	name: 'street.furniture',
	version: 1,
	about: {
		family: 'street furniture',
		grown: 'all',
		from: 'turned, bent and lofted shapes in engine/people/models/, paint and cloth by the seed, distances of its models (engine/people/catalog.ts)',
		lacks:
			'the measures of each piece are constants in its own function, so only paint, stretch and distances have sliders'
	},
	says: 'In: paints, stretch, distances in metres. Out: one thing in the table that draws all furniture in one call. A fine and a plain model, and a last one for afar.',
	own: Object.fromEntries(KINDS.filter(isOther).map((kind) => [kind, rowOf(kind)])),
	limits: LIMITS,
	wrong: ({ fine, seen }) => (fine < seen ? [] : ['it is fine for longer than it is seen']),
	most: { calls: 2, triangles: 20_000, mb: 2 },
	cost: (row, key) => ask(furniture.show!(row, 1, key)),
	show: ({ tints, trims, long, summer }, seed, key) =>
		put([
			thing(key as ThingKind, 0, 0, {
				heading: Math.PI,
				y: key === 'wire' ? 1.4 : 0,
				long: key === 'wire' ? long * 8 : long,
				tint: read(of(tints, seed, 1)),
				trim: read(of(trims, seed, 2)),
				extra: chance(seed, 3),
				summer: summer === 'yes'
			})
		])
};
