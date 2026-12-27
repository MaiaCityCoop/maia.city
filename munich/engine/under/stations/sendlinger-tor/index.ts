// Sendlinger Tor: the U1, U2 and U7 in two tubes under the U3 and U6, rebuilt from 2017 to 2024.
// Real already: outlines, heights, stairs, tracks, trains. Plain: surfaces, lamps, signs.
import type { Station } from '..';
import { type Look, PLAIN, plainRoom } from '../plain';

/** The yellow of the lower hall is told by a source; the blue of the upper one is from memory. */
const LOOKS: Record<string, Look> = {
	'sendlinger-tor-2': { ...PLAIN, wall: [0.08, 0.17, 0.3], rough: 0.25 },
	'sendlinger-tor-3': { ...PLAIN, wall: [0.6, 0.43, 0.06], rough: 0.25 }
};

export const station: Station = {
	folder: 'sendlinger-tor',
	room: (floor, ways) => plainRoom(floor, ways, LOOKS[floor.name])
};
