// The seven weathers of the city, each as the handful of numbers that every part reads.
import type { Season, Weather } from '../../film/types';
import { airFor } from '../../engine/air';
import type { Air } from '../../engine/part';
import { DAY, sunAt } from '../../engine/sun';
import type { Family } from '../families';
import type { Limits } from '../limits';
import { ask } from './alone';
import { corner } from './corner';

export type Sky = Pick<Air, 'cover' | 'rain' | 'snowfall' | 'fog' | 'wind' | 'wet' | 'snow'> & {
	season: string;
	hour: number;
};
export const SEASONS: Limits = { words: Object.keys(DAY) };
const SHARES = ['cover', 'rain', 'snowfall', 'fog', 'wind', 'wet', 'snow'] as const;

/** The air of a row: what airFor() answers, with the row's numbers in the place of its own. */
export function airOf(row: Partial<Sky>, season: Season, hour: number, weather: Weather): Air {
	const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
	for (const name of SHARES) if (row[name] !== undefined) air[name] = row[name];
	return air;
}

/** When each is usually met: snow in January, the others in July. */
function usual(weather: Weather): Sky {
	const season: Season = weather === 'snow' ? 'winter' : 'summer';
	const hour = weather === 'fog' ? 8 : 14;
	const air = airOf({}, season, hour, weather);
	const { cover, rain, snowfall, fog, wind, wet, snow } = air;
	return { cover, rain, snowfall, fog, wind, wet, snow, season, hour };
}
const WEATHERS: Record<Weather, true> = {
	...{ clear: true, cloudy: true, overcast: true, rain: true },
	...{ storm: true, snow: true, fog: true }
};

export const weathers: Family<Sky> = {
	name: 'weather.air',
	version: 1,
	about: {
		family: 'weather',
		grown: 'all',
		from: 'cover, rain, snowfall, fog and wind (engine/air.ts), and from those: clouds, their shadow, puddles, rings in them, snow on what faces up, haze, umbrellas, a river that rises',
		lacks:
			'LOOKS in engine/air.ts is not exported, so a changed row reaches this picture but not the city yet; there is no hail, and wind moves leaves but no cloth',
		stage: 'place'
	},
	says: 'In: shares from 0 to 1 and metres a second. Out: the one Air every part of the city reads. `wet` and `snow` are what already lies on the ground.',
	own: Object.fromEntries((Object.keys(WEATHERS) as Weather[]).map((w) => [w, usual(w)])),
	limits: {
		...{ cover: [0, 1], rain: [0, 1], snowfall: [0, 1], fog: [0, 1], wind: [0, 25] },
		...{ wet: [0, 1], snow: [0, 1], season: SEASONS, hour: [0, 24] }
	},
	most: { calls: 30, triangles: 120_000, mb: 12 },
	cost: (row, key) => ask(weathers.show!(row, 1, key)),
	show(row, seed, key) {
		const season = row.season as Season;
		const air = airOf(row, season, row.hour, key as Weather);
		return corner({ air, day: DAY[season] }, seed);
	}
};
