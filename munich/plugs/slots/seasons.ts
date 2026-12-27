// The four seasons on one street corner: the sun's day, the leaves, the clothes, the snow.
import type { Season, Weather } from '../../film/types';
import { DAY } from '../../engine/sun';
import type { Family } from '../families';
import { ask } from './alone';
import { corner } from './corner';
import { airOf } from './weathers';

export type Quarter = {
	/** Day of the year whose sun shines. */
	day: number;
	hour: number;
	weather: string;
	/** Snow that lies, 0 to 1, and how wet everything is. */
	snow: number;
	wet: number;
};
const own = (season: Season): Quarter => {
	const { snow, wet } = airOf({}, season, 13, 'clear');
	return { day: DAY[season], hour: 13, weather: 'clear', snow, wet };
};

export const seasons: Family<Quarter> = {
	name: 'weather.season',
	version: 1,
	about: {
		family: 'seasons',
		grown: 'all',
		from: 'one day of the year for each (DAY in engine/sun.ts); leaves and blossom of twelve kinds of trees, grass, beds, clothes, parasols, ice and fallen leaves each keep a row for the four seasons',
		lacks:
			'there are four steps and nothing between them: no week in which the leaves turn; beds and hedges do not carry snow',
		stage: 'place'
	},
	says: 'In: a day, an hour, a weather. Out: the season every part reads by its name. What a season does to a tree or a lawn stands in the rows of those slots.',
	own: Object.fromEntries((Object.keys(DAY) as Season[]).map((s) => [s, own(s)])),
	limits: {
		...{ day: [1, 365], hour: [0, 24], snow: [0, 1], wet: [0, 1] },
		weather: { words: ['clear', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'fog'] }
	},
	most: { calls: 30, triangles: 120_000, mb: 12 },
	cost: (row, key) => ask(seasons.show!(row, 1, key)),
	show({ day, hour, weather, snow, wet }, seed, key) {
		const air = airOf({ snow, wet }, key as Season, hour, weather as Weather);
		return corner({ air, day }, seed);
	}
};
