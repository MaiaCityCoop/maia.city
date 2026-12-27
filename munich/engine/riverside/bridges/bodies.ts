// The bridges as somebody meets them who walks over them or under them: parapets, lamps and
// statues over the deck, piers and arches below it, all cut out of the shape they are drawn with.
import type { BufferGeometry } from 'three';
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Mould } from '../../mould';
import { BRIDGES } from '.';
import { deckOf } from '../decks';
import { mould, siteOf } from './raise';

/** Metres under the pavement at which the street's own body begins, and from the water down to
 * where feet may stand on the gravel. */
const [STREET, GRAVEL] = [0.6, 0.6];

export const bridgeMoulds = (
	land: HeightAt,
	drawn: (name: string) => BufferGeometry | undefined = () => undefined
): Mould[] =>
	BRIDGES.flatMap((bridge): Mould[] => {
		const { name } = bridge;
		const { from, to, wide } = deckOf(name);
		const at: Pt = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const reach = Math.hypot(to[0] - from[0], to[1] - from[1], wide) / 2;
		const shape = () => drawn(name) ?? mould(bridge, siteOf(bridge, land), 1);
		const site = siteOf(bridge, land);
		const deck = (x: number, z: number) => site.laid.at(x, z) - STREET;
		const bed = site.water - GRAVEL;
		return [
			{ name, at, reach, shape },
			{ name: `${name}, below`, at, reach, shape, land: () => bed, under: deck }
		];
	});
