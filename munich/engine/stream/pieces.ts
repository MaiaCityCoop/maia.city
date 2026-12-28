// What a heavy place falls into, so that no single thing needs more room than a phone can make: a
// stadium is a building, and people on its rows, and a match. Each comes and goes by itself under
// the one lid (keeper.ts); the page of a computer still builds all of it in one (engine/parts.ts).
import type { Frame, Part } from '../part';
import type { Kit, Place } from '../parts';
import type { PieceName } from './budget';

/** How the place itself is called among its pieces. */
export const PLACE = 'place';

export type Piece = {
	name: PieceName;
	/** Metres from the place, or from its own spots, up to which somebody wants it. */
	reach: number;
	/** Where it stands, if not on the place itself: under each name one of its own, with its spots. */
	at?: Readonly<Record<string, readonly Place[]>>;
	/** Another piece without which it is not to be; without a name, that is the place itself. */
	on?: PieceName;
	/** What stands only for a part of the year or of the day, or for somebody who is about to enter. */
	when?(frame?: Frame, id?: string): boolean;
	/** `id` is one of the names in `at`. */
	build(kit: Kit, id: string): Part | Promise<Part> | Generator<unknown, Part>;
};
