// From a season, an hour and a weather to the numbers every part reads. In the free city the state
// eases over; a film jumps to it, and both pass through the same function.
import type { Season, Weather } from '../film/types';
import type { Air } from './part';
import type { Sun } from './sun';

type Look = Pick<Air, 'cover' | 'rain' | 'snowfall' | 'fog' | 'wind'>;

const LOOKS: Record<Weather, Look> = {
	clear: { cover: 0.16, rain: 0, snowfall: 0, fog: 0, wind: 2 },
	cloudy: { cover: 0.5, rain: 0, snowfall: 0, fog: 0, wind: 4 },
	overcast: { cover: 0.92, rain: 0, snowfall: 0, fog: 0.12, wind: 4 },
	rain: { cover: 0.95, rain: 0.6, snowfall: 0, fog: 0.22, wind: 6 },
	storm: { cover: 1, rain: 1, snowfall: 0, fog: 0.28, wind: 15 },
	snow: { cover: 0.94, rain: 0, snowfall: 0.8, fog: 0.3, wind: 3 },
	fog: { cover: 0.75, rain: 0, snowfall: 0, fog: 1, wind: 0.8 }
};

/** How much of the window boxes is in flower. In winter they hold fir twigs. */
export const BLOOM: Record<Season, number> = { spring: 0.7, summer: 1, autumn: 0.75, winter: 0 };

/** Seconds until water dries and snow melts or settles, in the free city's quickened weather. */
const DRY = 40;
const SETTLE = 25;

export function airFor(season: Season, weather: Weather, hour: number, sun: Sun): Air {
	const look = LOOKS[weather];
	const cold = season === 'winter';
	return {
		...look,
		season,
		weather,
		hour,
		// Rain in a Munich January lies on old snow; snow in July does not stay.
		wet: Math.max(look.rain > 0 ? 1 : 0, weather === 'snow' && !cold ? 0.5 : 0),
		snow:
			weather === 'snow' && cold
				? 1
				: weather === 'snow'
					? 0.35
					: cold && look.rain === 0
						? 0.25
						: 0,
		windTo: [0.86, 0.51],
		night: Math.min(Math.max((3 - sun.altitude) / 7, 0), 1),
		flash: 0
	};
}

const toward = (a: number, b: number, rate: number) => a + (b - a) * (1 - Math.exp(-rate));

/** Moves the state towards its target: clouds in seconds, puddles and snow far slower. */
export function easeAir(now: Air, to: Air, dt: number): Air {
	const quick = dt / 4;
	return {
		...to,
		cover: toward(now.cover, to.cover, quick),
		rain: toward(now.rain, to.rain, quick),
		snowfall: toward(now.snowfall, to.snowfall, quick),
		fog: toward(now.fog, to.fog, quick),
		wind: toward(now.wind, to.wind, quick),
		wet: toward(now.wet, to.wet, dt / (to.wet > now.wet ? 6 : DRY)),
		snow: toward(now.snow, to.snow, dt / SETTLE),
		night: to.night,
		flash: now.flash
	};
}
