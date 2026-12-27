// Where the five stone tables stand by the Isar in Untergiesing, and the two benches beside them:
// all from the map, in the metres of the place (x along the tables, z from one table to the next).
import type { HeightAt } from '../../../city/height';
import type { Place } from '../../../modules/door/contract';
import { floorOf, toCity, toPlace } from '../../../modules/play/place';
import manifest from '../manifest.json';

export const PLACE = manifest.place as unknown as Place;
export const TABLES = [-6, -3, 0, 3, 6] as const;
export const TABLE = { long: 2.74, wide: 1.525, high: 0.76, net: 0.1525 } as const;
/** They look west, over the tables. */
export const BENCHES = [
	{ x: 4.07, z: 3.08 },
	{ x: 3.9, z: 7.06 }
] as const;
export const BENCH = { long: 1.8, deep: 0.5, seat: 0.45 } as const;

/** The ground as the game knows it: a plane that rises a little to the east. */
export function planeOf(height: HeightAt): (x: number, z: number) => number {
	const zero = floorOf(PLACE, height);
	const f = (x: number, z: number) => {
		const c = toCity(PLACE, x, z);
		return height(c.x, c.z) - zero;
	};
	const [e, w, s, n] = [f(9, 0), f(-9, 0), f(0, 10), f(0, -10)];
	return (x, z) => (e + w + s + n) / 4 + ((e - w) / 18) * x + ((s - n) / 20) * z;
}

/** Metres to the ground that shoes have worn bare, negative on it: round the tables, over to the
 * benches, and the way people come from the path in the east. */
export function toBare(x: number, z: number): number {
	const box = (cx: number, cz: number, w: number, d: number, r: number) => {
		const [u, v] = [Math.abs(x - cx) - w + r, Math.abs(z - cz) - d + r];
		return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - r;
	};
	return Math.min(box(0, 0, 3.2, 7.6, 1.8), box(3.6, 5, 1.5, 3.4, 1.2));
}
/** Where no blade of the meadow grows; asked for every one of them, so far off it ends at once. */
export function played(x: number, z: number): boolean {
	const [dx, dz] = [x - PLACE.at[0], z - PLACE.at[1]];
	if (dx * dx + dz * dz > 150) return false;
	const own = toPlace(PLACE, x, z);
	return toBare(own.x, own.z) < 0.15 + 0.3 * Math.sin(own.x * 2.1 + 1) * Math.sin(own.z * 1.7);
}
