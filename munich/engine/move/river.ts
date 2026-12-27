// The rivers for whoever goes on foot or on wheels: a place where nobody walks, wherever the water
// is deeper than a shoe, and the bridges, on whose decks one crosses it. The map's land runs on
// over the water at the height of its banks, so without this one would walk on the air above it.
import type { HeightAt } from '../../city/height';
import { inLake } from '../lake/seam';
import { onDeck } from '../riverside/decks';
import { waterAt } from '../water/surface';
import type { Indoors } from './space';

/** Metres of water in which nobody puts down a foot. */
const DEEP = 0.25;
/** Metres over the banks from which on somebody flies and may go where they like. */
const FLIES = 1.1;

/** Whether a foot would come down in a river or a stream. The lake has its own answer: shore.ts. */
export const inRiver = (x: number, z: number): boolean =>
	(waterAt(x, z, 0)?.depth ?? 0) > DEEP && !onDeck(x, z) && !inLake(x, z);

/** The rivers as a place one cannot enter; everywhere else it has no say. */
export const riverOf = (height: HeightAt): Indoors => ({
	floor: () => null,
	free: (x, y, z) => (y < height(x, z) + FLIES && inRiver(x, z) ? false : null)
});
