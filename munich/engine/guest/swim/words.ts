// What the water tells about itself: how warm it is, how long one stays in it, and what is allowed
// there in reality. One short line each, said once.
import type { Season } from '../../../film/types';
import { inLake } from '../../lake/seam';

/**
 * Degrees of the Isar at Munich. The mean of August is 16.6 and that of December 5.2 (state gauge
 * at Munich, 1980 to 2026); the days between them are read off the curve that joins the two.
 */
const ISAR: Record<Season, number> = { spring: 9, summer: 16, autumn: 11, winter: 4 };
/** The lake is shallow and stands still, so it follows the air: our own estimate. */
const LAKE: Record<Season, number> = { spring: 13, summer: 21, autumn: 11, winter: 2 };

export type Which = 'the lake' | 'the Eisbach' | 'the stream' | 'the Isar';

/** Whose water it is. `swing` tells the river from its streams: it rises and falls the most. */
export function whichAt(x: number, z: number, swing: number): Which {
	if (inLake(x, z)) return 'the lake';
	if (swing > 0.6) return 'the Isar';
	// From the bridge at the museum to where it leaves the park.
	const eisbach = z < -655 && x > 880 - (z + 655) * 0.02;
	return eisbach ? 'the Eisbach' : 'the stream';
}

export const degrees = (which: Which, season: Season): number =>
	(which === 'the lake' ? LAKE : ISAR)[season];

/** Seconds until the cold sends one out. A swimmer in summer stays as long as they like. */
export function endures(warm: number): number {
	if (warm >= 15) return Infinity;
	if (warm >= 8) return 60 * (warm - 5);
	return 25 + warm * 5;
}

/** Between these the river runs along walls to its weirs, and nobody may swim there. */
const TOWN = { south: 1130, north: 60 };

export function truth(which: Which, z: number, season: Season): string {
	const name = which.replace(/^t/, 'T');
	const warm = `${name}, ${degrees(which, season)} °C.`;
	if (which === 'the Eisbach' || which === 'the lake')
		return `${warm} In reality nobody is allowed to swim here`;
	if (which === 'the Isar' && z < TOWN.south && z > TOWN.north)
		return `${warm} In reality swimming is forbidden here: the weirs kill`;
	return endures(degrees(which, season)) < 60 ? `${warm} Only a short dip` : warm;
}

export const SAYS = {
	jump: 'Jump in',
	swim: 'Swim',
	dive: 'Dive',
	rise: 'Come up',
	stand: 'Stand up',
	ladder: 'Climb the ladder',
	down: 'Climb down to the water',
	out: 'Climb out',
	rope: 'The rope leads you to the bank',
	near: 'Weir ahead. Swim to the bank',
	shallow: 'Weir ahead. Stay near the bank',
	strong: 'The river is stronger. Swim across it, to the bank',
	high: 'Too high to jump',
	thin: 'Too shallow to jump',
	along: 'Walk along the bank to a flat place',
	into: 'Walk into the water. The river takes you along',
	weir: 'The weir. Nobody swims here',
	cold: 'Too cold. Out of the water'
} as const;
