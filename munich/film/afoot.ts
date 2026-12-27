// Where a camera at eye height may stand. A house is only drawn from outside, so a camera inside one
// sees a black floor and window frames in the air, and whoever looks at the picture hunts a fault
// that is not there.
import type { Walls } from '../city/outlines';

/** Nearer than this to a wall the wall fills half of the picture. */
const CLEAR = 2.2;
const FAR = 60;

/** The nearest place out of doors to a point, which is the point itself where it is free. */
export function afoot(walls: Pick<Walls, 'blocks'>, x: number, z: number): [number, number] {
	for (let far = 0; far <= FAR; far += 1) {
		const around = far ? Math.ceil(far * 6) : 1;
		for (let k = 0; k < around; k++) {
			const a = (k / around) * 2 * Math.PI;
			const [px, pz] = [x + Math.cos(a) * far, z + Math.sin(a) * far];
			if (!walls.blocks(px, pz, CLEAR)) return [px, pz];
		}
	}
	return [x, z];
}
