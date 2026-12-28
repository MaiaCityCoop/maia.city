// The stadium in a city that streams: the building is the place, and these come after it.
import type { Piece } from '../stream/pieces';
import { asPart } from './came';
import { buildCrowd } from './crowd';
import { buildMatch } from './match';

/** Metres from the middle of the pitch: from farther away one sees the building alone, for its
 * stands and roofs hide who is in it, and from high above a head is smaller than a pixel. */
export const STADIUM_PIECES: readonly Piece[] = [
	{ name: 'crowd in the stadium', reach: 420, build: (kit) => asPart(buildCrowd, kit) },
	{ name: 'match in the stadium', reach: 300, build: (kit) => asPart(buildMatch, kit) }
];
