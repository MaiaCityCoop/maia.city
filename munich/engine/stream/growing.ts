// What stands all over the city and never has to be built anew: all that grows, and the furniture of
// the streets. The one place where both join a city that comes as one goes (open.ts).
import type { Season } from '../../film/types';
import type { Member } from '../move/offers';
import type { Turn } from '../part';
import type { Kit } from '../parts';
import type { PartName } from '../solid/register';
import { type Green, openGreen } from './green';
import type { TileFiles } from './houses';
import { type Stream, whole } from './index';
import { type Furniture, openStreet } from './street';

export type Growing = {
	parts: Member[];
	/** Whose bodies come with these and not from the register of the whole map. */
	solid: PartName[];
	green?: Green;
	street?: Furniture;
	/** A part of the city stands in its place now, or has gone: what the map has there gives way in
	 * this very frame, or is back. */
	replace(name: string, there: boolean): void;
};

export async function openGrowing(
	kit: Kit,
	stream: Stream,
	{ green: tiles, street: things }: TileFiles,
	how: { turn: Turn; there: readonly string[]; season?: Season }
): Promise<Growing> {
	const green = tiles && (await openGreen(kit, stream, tiles, how));
	// The smallest city has nobody in its streets, and no furniture for them.
	const furnished = things && kit.small?.rung !== 'bare';
	const street = furnished ? await openStreet(kit, stream, whole(things), how) : undefined;
	const all = [green, street].filter((it) => !!it);
	return {
		...{ parts: all, green, street },
		solid: [...(green ? ['trees' as const] : []), ...(street ? ['people' as const] : [])],
		replace: (name, is) => {
			for (const it of all) it.replace(name, is);
		}
	};
}
