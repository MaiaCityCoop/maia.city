// The sun over one street corner. Where it stands follows from day, hour and Munich's place on
// earth; its colour and the sky's follow from the air it shines through. The hours are names.
import type { Season } from '../../film/types';
import { DAY } from '../../engine/sun';
import type { Family } from '../families';
import { ask } from './alone';
import { corner } from './corner';
import { airOf, SEASONS } from './weathers';

export type Hour = { hour: number; day: number; season: string; cover: number };
const at = (hour: number, season: Season = 'summer', cover = 0.16): Hour => ({
	...{ hour, day: DAY[season], season, cover }
});

export const suns: Family<Hour> = {
	name: 'light.sun',
	version: 1,
	about: {
		family: 'sun',
		grown: 'all',
		from: 'the equations of the sun for latitude and longitude of Marienplatz (engine/sun.ts); air, haze and ozone scatter its light into the colours of the sky (engine/sky/atmosphere.ts); below the horizon the moon, the stars and the city’s own glow take over',
		lacks:
			'the strength of haze and ozone are constants in AIR, worked into tables when the first sky is drawn, so they have no slider; the moon always waxes to the same shape',
		stage: 'place'
	},
	says: 'In: an hour of a day. Out: direction, colour and strength of the one light that throws shadows, the light of the sky, and the exposure an eye would choose.',
	own: {
		dawn: at(5.6),
		morning: at(8.5),
		noon: at(13.2),
		afternoon: at(17.5),
		sunset: at(20.8),
		'blue-hour': at(21.7),
		night: at(23.5),
		'winter-noon': at(12.2, 'winter')
	},
	limits: { hour: [0, 24], day: [1, 365], season: SEASONS, cover: [0, 1] },
	most: { calls: 30, triangles: 120_000, mb: 12 },
	cost: (row, key) => ask(suns.show!(row, 1, key)),
	show({ hour, day, season, cover }, seed) {
		const air = airOf({ cover }, season as Season, hour, 'clear');
		return corner({ air, day }, seed);
	}
};
