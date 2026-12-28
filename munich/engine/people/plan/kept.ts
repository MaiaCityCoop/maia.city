// The furnished streets, laid out once for a city however many ask: whoever draws them, and the
// register of what lets nobody through (solid/street.ts). A phone keeps of it what is asked again
// while one walks there, and lays the rest out anew should anybody want it.
import { type Outline, Walls } from '../../../city/outlines';
import type { Kit } from '../../parts';
import { made } from '../../render/queue';
import { wholeMap } from '../../whole';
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
	const land = { baked: wholeMap(baked), height, walls: new Walls(list as Outline[]) };
	const town = yield* peopling(land);
	// Somebody may have been in a hurry meanwhile: there is one town for all.
	const theirs = kept();
	if (theirs) return theirs;
	towns.set(baked, { list, town });
	return town;
}

/** What only those ask who are put onto the streets, once: the ways are millions of numbers. */
const ONCE = ['ways', 'people', 'streets', 'spots', 'signals'] as const;

/** Everybody walks and drives: what is known about the streets from now on is what stands on them
 * and where there is room. Whoever asks for more gets the same as before, after seconds of work. */
export function restTown(asked: Asked): void {
	const own = towns.get(asked.baked);
	if (own?.list !== asked.list) return;
	const { floor, bodies, things, mappedLamps } = own.town;
	const town = { floor, bodies, things, mappedLamps } as Town;
	const again = (): Town => {
		if (towns.get(asked.baked)?.town === town) towns.delete(asked.baked);
		// The ground is the same one, and lies folded: laid anew it would take ten times the room.
		return Object.assign(townOf(asked), { floor, bodies });
	};
	for (const name of ONCE)
		Object.defineProperty(town, name, { get: () => again()[name], enumerable: true });
	towns.set(asked.baked, { list: asked.list, town });
}
