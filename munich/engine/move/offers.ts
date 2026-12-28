// What a part of the city may bring for whoever moves; engine/move/index.ts collects it.
import type { Guests, Road } from '../guest';
import type { Part } from '../part';
import type { Walkers } from './passers';
import type { Rides } from './ride';
import type { Indoors } from './space';
import type { Street } from './street';

export type Offers = {
	street?: Street;
	rides?: Rides;
	indoors?: Indoors;
	/** The bodies it has by the map alone (solid/register.ts), if it came to a city that stands. */
	bodies?: Indoors;
	road?: Road;
	/** Those who walk there: nobody runs through them (passers.ts). */
	walkers?: Walkers;
	/** What one can take there oneself, a boat or a board: told to whoever moves as soon as both are
	 * there. What it returns takes it back when the place goes. */
	joins?(guests: Guests): () => void;
};

/** A part as it stands in the city. Offers are found by their names, so a field of a part's own that
 * is called like one would be taken for it: nobody could walk any more. The compiler refuses that at
 * the door (standing.ts), as long as nothing on the way there calls the part a mere `Part`. */
export type Member = Part & Offers;
