// Who is out in a small city (engine/pocket.ts). Every person is a row in tables on the card, seen or
// not, so whoever would never come out there, or is too far away to be met, has none.
import { type Small, tooFar } from '../small';
import type { Person } from './crowd';

/** The share of the people that a weak card draws; whoever is out stays the same person. */
export const THIRD = 0.35;

/** The place on somebody's round, or their spot, that is nearest to where the city was opened. */
function nearest({ loop, x, z }: Person, eye: Small): [number, number] {
	if (!loop) return [x, z];
	const { minX, maxX, minZ, maxZ } = loop;
	return [Math.min(Math.max(eye.x, minX), maxX), Math.min(Math.max(eye.z, minZ), maxZ)];
}

export function outIn(list: readonly Person[], small?: Small): readonly Person[] {
	if (!small) return list;
	const far = tooFar(small);
	return list.filter((p) => p.rank < THIRD && !far(...nearest(p, small)));
}
