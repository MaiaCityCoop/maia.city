// Isartor: one island platform of the S-Bahn between two tracks, a mezzanine at each end.
// Real already: outlines, heights, stairs, tracks, trains. Plain: surfaces, lamps, signs.
import type { Station } from '..';
import { type Look, PLAIN, plainRoom } from '../plain';

/** Wall colours are from memory and only tell the halls apart. */
const LOOKS: Record<string, Look> = {
	'isartor-2': { ...PLAIN, wall: [0.4, 0.38, 0.33] }
};

export const station: Station = {
	folder: 'isartor',
	room: (floor, ways) => plainRoom(floor, ways, LOOKS[floor.name])
};
