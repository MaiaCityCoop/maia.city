// Marienplatz: two S-Bahn halls one above the other, the two tubes of the U3 and U6 below them, and
// the mezzanine under the square. Outlines, heights, stairs, tracks and trains follow the map. The
// mezzanine has its red ceiling and white glass of 2015, the tubes their orange-red enamel; how the
// panels are cut is from memory and not measured.
import type { Station } from '..';
import { ENAMEL, GRANITE } from '../finish.glsl';
import { type Look, PLAIN, plainRoom } from '../plain';
import { GLASS, RED } from './finish.glsl';
import { fittings, platform } from './fittings';

const LOOKS: Record<string, Look> = {
	'marienplatz-2': { ...PLAIN, more: platform },
	'marienplatz-3': { ...PLAIN, more: platform },
	'marienplatz-1': {
		...PLAIN,
		...{ way: [0.72, 0.725, 0.7], floor: [0.33, 0.325, 0.31], ceiling: [0.42, 0.022, 0.012] },
		skins: {
			floor: { ...GRANITE, rough: 0.22 },
			// The lamps' lids send their light straight down, so less comes back red than off a bulb's.
			ceiling: { ...RED, rough: 0.2, mean: [0.75, 3, 4] },
			way: { ...GLASS(2.75), rough: 0.1 }
		},
		more: fittings
	},
	'marienplatz-4': {
		...PLAIN,
		...{ wall: [0.6, 0.605, 0.59], way: [0.6, 0.605, 0.59], floor: [0.21, 0.206, 0.195] },
		skins: {
			floor: { ...GRANITE, rough: 0.27 },
			track: { ...ENAMEL, colour: [0.56, 0.088, 0.016], rough: 0.2 }
		},
		more: platform
	}
};

export const station: Station = {
	folder: 'marienplatz',
	room: (floor, ways) => plainRoom(floor, ways, LOOKS[floor.name])
};
