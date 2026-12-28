// The mover's space is made once, but in a small city parts come and go (engine/stream/sites.ts):
// what they bring to stand on or to bump into comes with them, and goes with them.
import type { Object3D } from 'three';
import { type Body, isPost } from '../body';
import type { Guests } from '../guest';
import type { Part } from '../part';
import type { Surfing } from '../play/surf/ride/surfing';
import type { Offers } from './offers';
import { solidsOf } from './solids';
import type { Indoors, Space } from './space';

/** A city that says who comes to stand in it, and who goes. */
export type Comings = { comings: Set<(part: Part, there: boolean) => void> };

/** Brings into the space what stands, and what comes later. Whoever made the space calls what this
 * returns when they go, or the city would hold on to it. */
export function follow(
	city: Comings | undefined,
	parts: readonly Offers[],
	space: Space
): () => void {
	const tell = ({ indoors, bodies }: Offers, there: boolean) => {
		for (const room of [indoors, bodies])
			if (room && there) space.enter(room);
			else if (room) space.leave(room);
	};
	for (const part of parts) tell(part, true);
	const hears = (part: Part, there: boolean) => tell(part as Offers, there);
	city?.comings.add(hears);
	return () => void city?.comings.delete(hears);
}

/** The same for whoever takes a boat or a board: both come and go with their place. What it returns
 * takes them all back, for when whoever takes them goes and the place stays. */
export function joined(
	city: Comings | undefined,
	parts: readonly Offers[],
	guests: Guests
): () => void {
	const taken = new Map<Offers, (() => void) | undefined>();
	const tell = (part: Offers, there: boolean) => {
		if (there) return void (part.joins && taken.set(part, part.joins(guests)));
		taken.get(part)?.();
		taken.delete(part);
	};
	for (const part of parts) tell(part, true);
	const hears = (part: Part, there: boolean) => tell(part as Offers, there);
	city?.comings.add(hears);
	return () => {
		city?.comings.delete(hears);
		for (const gives of taken.values()) gives?.();
		taken.clear();
	};
}

/** The bodies of a part that comes to a standing city, as something it brings; nothing if it has
 * none. What is there for a part of the year stands only then. */
export function brought(bodies: readonly Body[]): Indoors | undefined {
	if (!bodies.length) return undefined;
	// Blocks come before posts in every lot of solids.
	const sorted = [...bodies.filter((b) => !isPost(b)), ...bodies.filter(isPost)];
	const own = solidsOf(sorted);
	return {
		...{ floor: () => null, free: () => null, solids: () => own },
		season: (now) =>
			sorted.forEach(({ seasons }, i) => {
				if (seasons) own.gone[i] = seasons.includes(now) ? 0 : 1;
			})
	};
}

/** The board at the wave, if the wave stands in this city. */
export function wave(scene: Object3D): Surfing | undefined {
	const all: Surfing[] = [];
	scene.traverse(({ userData: { surfing } }) => surfing && all.push(surfing));
	return all[0];
}
