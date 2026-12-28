// The light the famous buildings have of their own, and what the season does to their flowers.
import { BLOOM } from '../air';
import type { Air } from '../part';
import type { Lamps } from './material';

/** Lamps come on at dusk; after midnight the city turns most of them off. */
const flood = (hour: number, night: number) => night * (hour > 0.5 && hour < 5 ? 0.35 : 1);

export function lit(lamps: Lamps, { hour, night, season }: Pick<Air, 'hour' | 'night' | 'season'>) {
	lamps.uHour.value = hour;
	lamps.uBloom.value = BLOOM[season];
	lamps.uFlood.value = flood(hour, night);
}
