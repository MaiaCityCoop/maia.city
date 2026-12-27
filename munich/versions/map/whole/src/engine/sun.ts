// Where the sun really stands over Munich (NOAA's solar equations, good to a hundredth of a degree
// or so). Shadows, sky and dusk all follow from this one direction.
import { ORIGIN } from '../city/geo';
import type { Season } from '../film/types';

const RAD = Math.PI / 180;
/** A day in the middle of each season, as the day of the year. */
export const DAY: Record<Season, number> = { spring: 115, summer: 196, autumn: 293, winter: 20 };

export type Sun = { altitude: number; azimuth: number; dir: [number, number, number] };

/** Local clock time to UTC: summer time from the end of March to the end of October. */
const offsetOf = (day: number) => (day > 87 && day < 300 ? 2 : 1);

export function sunAt(day: number, hour: number): Sun {
	const utc = hour - offsetOf(day);
	const g = ((2 * Math.PI) / 365) * (day - 1 + (utc - 12) / 24);
	const equation =
		229.18 *
		(0.000075 +
			0.001868 * Math.cos(g) -
			0.032077 * Math.sin(g) -
			0.014615 * Math.cos(2 * g) -
			0.040849 * Math.sin(2 * g));
	const declination =
		0.006918 -
		0.399912 * Math.cos(g) +
		0.070257 * Math.sin(g) -
		0.006758 * Math.cos(2 * g) +
		0.000907 * Math.sin(2 * g) -
		0.002697 * Math.cos(3 * g) +
		0.00148 * Math.sin(3 * g);
	const solar = utc * 60 + equation + 4 * ORIGIN.lon;
	const angle = (solar / 4 - 180) * RAD;
	const lat = ORIGIN.lat * RAD;
	const altitude = Math.asin(
		Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(angle)
	);
	const azimuth =
		Math.atan2(
			Math.sin(angle),
			Math.cos(angle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat)
		) + Math.PI;
	const flat = Math.cos(altitude);
	return {
		altitude: altitude / RAD,
		azimuth: azimuth / RAD,
		// Azimuth runs clockwise from north; north is -z, east is +x.
		dir: [flat * Math.sin(azimuth), Math.sin(altitude), -flat * Math.cos(azimuth)]
	};
}
