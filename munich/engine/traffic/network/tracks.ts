// The tram's tracks for whoever draws them. Which line runs where is not written down anywhere in
// here: the timetable knows it (engine/lines), and lines/ finds its way over the tracks.
import type { Pt } from '../../../city/geo';
import { dist, lengthOf } from './line';
import { pieces } from './lines/net';
import type { Street } from './streets';

export type { Route } from './lines/routes';

/** Every track once, for the wires above them. */
export const allTracks = (streets: Street[]): Pt[][] =>
	pieces(streets).filter((l) => dist(l[0]!, l.at(-1)!) > 1 || lengthOf(l) > 3);
