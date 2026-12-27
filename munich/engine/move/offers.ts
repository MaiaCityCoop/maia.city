// What a part of the city may bring for whoever moves; engine/move/index.ts collects it.
import type { Road } from '../guest';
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
};
