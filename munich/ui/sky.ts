// The way the eye comes down: as long as there is nothing under the sky one looks at the sky, and
// when a city has come the look sinks to where the page opens.
import { type Placed, raised } from '../engine/zoom';

/** Seconds in which it comes down. */
const COMES = 0.7;

export const sinks = (up: number, dt: number): number =>
	up < 1e-3 ? 0 : up * Math.exp(-dt / COMES);

/** A look lifted towards the sky: with 1 there is nothing but sky, with 0 it is as it was. */
export function lifted(seen: Placed, up: number): Placed {
	if (!up) return seen;
	const { eye, look, fov } = seen;
	const flat = Math.hypot(look[0] - eye[0], look[2] - eye[2]);
	const pitch = Math.atan2(look[1] - eye[1], flat);
	look[1] = eye[1] + Math.tan(pitch + raised(pitch, fov) * up) * flat;
	return seen;
}
