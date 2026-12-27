// Brakes against the metres that others measured on real vehicles.
import { drive, parked } from '../drive';
import type { MakeName } from '../makes';
import { Space } from '../space';
import { newWish } from '../wish';

const flat = new Space(() => 0, [], undefined, []);

/** Metres from a speed to standing with the whole weight on the brake. */
export function stop(make: MakeName, kmh: number, sky: Parameters<typeof drive>[4]): number {
	const w = parked(make, 0, 0, 0, flat);
	w.v = kmh / 3.6;
	const wish = { ...newWish(), hold: true };
	for (let i = 0; w.v > 0 && i < 6000; i++) drive(w, wish, 1 / 60, flat, sky);
	return w.run;
}

// Measured by others: MOTORRAD (compact cars 36 m, R 1250 GS 40.2 m from 100 km/h), ADAC (Golf
// 23.2 m, motorcycle 25.3 m from 80 km/h; the best tyre on wet asphalt 34.2 m from 80 km/h), AUTO
// BILD (winter tyres 47.1 to 57.5 m from 100 km/h on wet asphalt, about 30 m from 50 km/h on
// snow), Engineering Proceedings 70/26 (bicycle, both brakes, dry: 5.08 m/s²).
export const DRY = { wet: 0, snow: 0 };
const WET = { wet: 1, snow: 0 };
export const SNOW = { wet: 0, snow: 1 };
export const STOPS: [MakeName, number, typeof DRY, number][] = [
	['compact', 100, DRY, 36],
	['compact', 80, DRY, 23.2],
	['compact', 100, WET, 52.3],
	['compact', 80, WET, 34.2],
	['compact', 50, SNOW, 30],
	['motorcycle', 100, DRY, 40.2],
	['motorcycle', 80, DRY, 25.3],
	['bike', 25, DRY, (25 / 3.6) ** 2 / (2 * 5.08)]
];
