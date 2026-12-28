// How far one sees from where one is: a file of its own, because the first picture asks it too, and
// that knows nothing of the parts of the city (parts.ts).
import type { Place } from './parts';

/** Metres up to which a part of one place is near: it is built before those of the whole city, and
 * seen from the street. */
export const NEAR = 1500;
/** Metres over the ground up to which houses and trees hide everything farther than that. */
const LOW = 12;

/** From the street nobody sees a lake two kilometres away. Once hidden it stays so for a while, or
 * a walk along the border would switch it on and off. */
export function outOfSight(at: Place, eye: { x: number; z: number }, above: number, was = false) {
	return above < LOW && Math.hypot(at[0] - eye.x, at[1] - eye.z) > (was ? NEAR : NEAR + 100);
}
