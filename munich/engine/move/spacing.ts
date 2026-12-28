// The space of whoever moves (space.ts), made in pieces: it takes half a second, and meanwhile the
// picture of the city goes on.
import type { HeightAt } from '../../city/height';
import type { Outline } from '../../city/outlines';
import type { Body } from '../body';
import type { Baked } from '../parts';
import { Roads } from './roads';
import { laying, Solids, sorted } from './solids';
import { Space } from './space';

/** A space for whoever has a picture to keep moving meanwhile: made in pieces. */
export function* spacing(
	height: HeightAt,
	list: readonly Outline[],
	baked: Baked | undefined,
	bodies: readonly Body[]
): Generator<void, Space> {
	const [blocks, posts] = sorted(bodies);
	const laid = yield* laying(blocks);
	yield;
	const solids = new Solids(blocks, posts, laid);
	yield;
	const roads = baked && new Roads(baked);
	yield;
	return new Space(height, list, baked, bodies, { solids, roads });
}
