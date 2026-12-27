// What lies on the ground at any place of the city, asked of the baked triangles themselves.
import type { Surface } from '../../city/layers';
import { kindsAt } from '../../bake/lies';
import { KINDS } from '../../engine/ground/kinds';
import { baked, once } from './town';

const asked = once(() => kindsAt(baked().ground.arrays));
/** The number of the kind of ground at a place, or -1 where the map has none. */
export const kindAt = (x: number, z: number): number => asked()(x, z);
export const nameAt = (x: number, z: number): string => KINDS[kindAt(x, z)]?.name ?? 'nothing';
export const surfaceAt = (x: number, z: number): Surface | null =>
	KINDS[kindAt(x, z)]?.surface ?? null;

/** Whether something lies within so many metres in one of eight directions. */
export function beside(
	x: number,
	z: number,
	far: number,
	is: (s: Surface | null) => boolean
): boolean {
	if (is(surfaceAt(x, z))) return true;
	for (let k = 0; k < 8; k++) {
		const a = (k * Math.PI) / 4;
		if (is(surfaceAt(x + Math.cos(a) * far, z + Math.sin(a) * far))) return true;
	}
	return false;
}
