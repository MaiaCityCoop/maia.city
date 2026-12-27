// The plain bodies of the map whose place this folder's own monuments take: all that stand round a
// point, by where their middle is, because a new bake may number them differently.
import type { Outline } from '../../../../city/outlines';
import type { Pt } from '../../../../city/geo';
import { middleOf, sizeOf } from '../../../landmarks/replaced';
import { ANGEL } from '../plan';

/** The boiler house's chimney in the yard of the Muffatwerk. */
export const CHIMNEY: Pt = [1025.9, 504.6];
const PLACES: readonly { at: Pt; round: number; most: number }[] = [
	{ at: ANGEL.at, round: 7.5, most: 120 },
	{ at: CHIMNEY, round: 3, most: 70 }
];

export function standing(list: readonly Outline[]): Set<number> {
	const mine = list.filter(({ ring }) => {
		const [x, z] = middleOf(ring);
		return PLACES.some(
			({ at, round, most }) => Math.hypot(at[0] - x, at[1] - z) < round && sizeOf(ring) < most
		);
	});
	return new Set(mine.map(({ i }) => i));
}
