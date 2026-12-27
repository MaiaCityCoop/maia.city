// Karlsplatz (Stachus): the round shopping floor, the S-Bahn with three platforms where one gets out
// on one side and in on the other, and the deepest halls of the network for the U4 and U5.
// Real already: outlines, heights, stairs, tracks, trains. Plain: surfaces, lamps, signs.
import type { Station } from '..';
import { type Look, PLAIN, plainRoom } from '../plain';

/** Wall colours are from memory and only tell the halls apart. */
const LOOKS: Record<string, Look> = {
	'karlsplatz-5': { ...PLAIN, wall: [0.45, 0.4, 0.27] }
};

export const station: Station = {
	folder: 'karlsplatz',
	room: (floor, ways) => plainRoom(floor, ways, LOOKS[floor.name])
};
