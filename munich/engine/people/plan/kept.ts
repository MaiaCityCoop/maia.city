// The furnished streets, laid out once for a city however many ask: whoever draws them, and the
// register of what lets nobody through (solid/street.ts).
import { type Outline, Walls } from '../../../city/outlines';
import type { Kit } from '../../parts';
import { populate, type Town } from '.';

type Asked = Pick<Kit, 'baked' | 'height'> & { list: readonly Outline[] };
const towns = new WeakMap<object, { list: readonly Outline[]; town: Town }>();

export function townOf({ baked, height, list }: Asked): Town {
	const kept = towns.get(baked);
	if (kept?.list === list) return kept.town;
	const town = populate({ baked, height, walls: new Walls(list as Outline[]) });
	towns.set(baked, { list, town });
	return town;
}
