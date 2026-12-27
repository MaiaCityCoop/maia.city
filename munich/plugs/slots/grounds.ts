// What one walks on: asphalt, setts, slabs, gravel, rails and the rest of the ground's kinds.
import { KINDS, kindOf, type Kind, LAYERS } from '../../engine/ground/kinds';
import { chance } from '../../engine/plants/species';
import type { Family } from '../families';
import { ask, read, written } from './alone';
import { patch } from './patch';

export type Ground = {
	colour: string;
	rough: number;
	/** Which drawn picture gives its grain, metres one repeat spans, how deep it looks. */
	picture: string;
	tile: number;
	bump: number;
};
/** Water has slots of its own, and a rail or a painted line alone is no ground to stand on. */
const APART = ['steel', 'groove', 'steelflush', 'grooveflush', 'paint', 'symbol', 'foam'];
const mine = KINDS.filter((k) => k.surface !== 'water' && !APART.includes(k.name));

export const grounds: Family<Ground> = {
	name: 'ground.kind',
	version: 1,
	about: {
		family: 'ground',
		grown: 'all',
		from: 'colour, roughness, picture, repeat and depth of each kind (engine/ground/kinds.ts); grain and joints drawn by code (pictures.ts); wear, puddles, seams and slabs decided point by point (shader/)',
		lacks:
			'sizes of slabs, setts and joints are constants of the shader; lawns in the city take their near blades from the meadow, and some materials beside the ground still use the photographs of engine/materials'
	},
	says: 'In: colour, roughness, one of the drawn pictures, metres. Out: a row in the ground’s two tables; the whole ground stays one material. The seed turns the street the piece was cut from.',
	own: Object.fromEntries(
		mine.map(({ name, colour, rough, layer, tile, bump }) => [
			name,
			{ colour: written(colour), rough, picture: LAYERS[layer]!, tile, bump }
		])
	),
	limits: {
		colour: 'colour',
		rough: [0.03, 1],
		picture: { words: LAYERS },
		tile: [0.4, 8],
		bump: [0, 2]
	},
	most: { calls: 2, triangles: 2_000, mb: 1 },
	cost: (row, key) => ask(grounds.show!(row, 1, key)),
	show({ colour, rough, picture, tile, bump }, seed, key) {
		const layer = LAYERS.indexOf(picture as (typeof LAYERS)[number]);
		const row = { colour: read(colour), rough, layer, tile, bump };
		// Along the street first, and from there in steps of a sixteenth of a round.
		const way = 64 + Math.floor(chance(seed, 4) * 16) * 4;
		return patch(Math.max(kindOf(key as Kind), 0), row, { way });
	}
};
