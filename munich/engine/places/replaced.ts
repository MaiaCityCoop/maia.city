// Which plain bodies of the map the garden's huts and its carousel stand in for, found by where
// their middle is.
import type { Outline } from '../../city/outlines';
import { middleOf } from '../landmarks/replaced';
import { CAROUSEL, HUTS } from './site';

export const bodiesHere = (list: readonly Outline[]): Set<number> =>
	new Set(
		list
			.filter(({ ring }) => {
				const [x, z] = middleOf(ring);
				return [...HUTS, CAROUSEL].some((h) => Math.hypot(h.x - x, h.z - z) < 1.2);
			})
			.map((o) => o.i)
	);
