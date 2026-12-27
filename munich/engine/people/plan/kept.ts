// The furnished streets, laid out once for a city however many ask: whoever draws them, and the
// register of what lets nobody through (solid/street.ts).
import { type Outline, Walls } from '../../../city/outlines';
import type { Kit } from '../../parts';
import { made } from '../../render/queue';
import { peopling, type Town } from '.';

type Asked = Pick<Kit, 'baked' | 'height'> & { list: readonly Outline[] };
const towns = new WeakMap<object, { list: readonly Outline[]; town: Town }>();

export const townOf = (asked: Asked): Town => made(settling(asked));

/** The same step by step, for a page whose picture has to go on moving. */
export function* settling({ baked, height, list }: Asked): Generator<void, Town> {
	const kept = () => {
		const own = towns.get(baked);
		return own?.list === list ? own.town : undefined;
	};
	const known = kept();
	if (known) return known;
	const town = yield* peopling({ baked, height, walls: new Walls(list as Outline[]) });
	// Somebody may have been in a hurry meanwhile: there is one town for all.
	const theirs = kept();
	if (theirs) return theirs;
	towns.set(baked, { list, town });
	return town;
}
