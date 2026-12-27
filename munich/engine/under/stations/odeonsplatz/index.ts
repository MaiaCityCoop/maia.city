// Odeonsplatz: the U3 and U6 under Ludwigstrasse, the U4 and U5 crossing far below them.
// Real already: outlines, heights, stairs, tracks, trains. Plain: surfaces, lamps, signs.
import type { Station } from '..';
import { type Look, PLAIN, plainRoom } from '../plain';

/**
 * Wall colours are from memory and only tell the halls apart. A source tells of fiery red ceramic
 * around the pillars of the U3 and U6; the map has no pillars, so they wait for the builder.
 */
const LOOKS: Record<string, Look> = {
	'odeonsplatz-2': { ...PLAIN, wall: [0.5, 0.42, 0.2] }
};

export const station: Station = {
	folder: 'odeonsplatz',
	room: (floor, ways) => plainRoom(floor, ways, LOOKS[floor.name])
};
