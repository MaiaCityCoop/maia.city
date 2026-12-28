// What stands all over the city and never has to be built anew: all that grows, the furniture of the
// streets, the bridges and the famous buildings. The one place where they join a city that comes as
// one goes (open.ts).
import type { Season } from '../../film/types';
import type { Member } from '../move/offers';
import type { Turn } from '../part';
import type { Kit } from '../parts';
import type { PartName } from '../solid/register';
import { type Green, openGreen } from './green';
import type { TileFiles } from './houses';
import { type Stream, whole } from './index';
import { openLandmarks } from './landmarks';
import { type Bridges, openRiverside } from './riverside';
import { type Furniture, openStreet } from './street';

export type Growing = {
	parts: Member[];
	/** Whose bodies come with these and not from the register of the whole map. */
	solid: PartName[];
	green?: Green;
	street?: Furniture;
	bridges?: Bridges;
	/** A part of the city stands in its place now, or has gone: what the map has there gives way in
	 * this very frame, or is back. */
	replace(name: string, there: boolean): void;
};

export async function openGrowing(
	kit: Kit,
	stream: Stream,
	{ green: tiles, street: things, stone }: TileFiles,
	how: { turn: Turn; there: readonly string[]; season?: Season }
): Promise<Growing> {
	const green = tiles && (await openGreen(kit, stream, tiles, how));
	// The smallest city has nobody in its streets, and no furniture for them.
	const furnished = things && kit.small?.rung !== 'bare';
	const street = furnished ? await openStreet(kit, stream, whole(things), how) : undefined;
	const bridges = stone?.riverside && (await openRiverside(kit, stream, stone.riverside, how.turn));
	const famous = stone?.landmarks && (await openLandmarks(kit, stream, stone.landmarks, how.turn));
	const all = [green, street].filter((it) => !!it);
	return {
		...{ parts: [...all, ...[bridges, famous].filter((it) => !!it)], green, street, bridges },
		solid: [...(green ? ['trees' as const] : []), ...(street ? ['people' as const] : [])],
		replace: (name, is) => {
			for (const it of all) it.replace(name, is);
		}
	};
}
