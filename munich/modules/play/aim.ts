// A click or a tap on the picture as a direction in the city: what a game is told of a pointer.
import type { Cam } from '../../engine/move/wish';
import { fovOn } from '../../engine/zoom';

/** The way from an eye through a pixel of its picture. */
export function aimAt(
	{ yaw, pitch, fov }: Pick<Cam, 'yaw' | 'pitch' | 'fov'>,
	{ x, y }: { x: number; y: number },
	{ clientWidth: wide, clientHeight: high }: { clientWidth: number; clientHeight: number }
): { yaw: number; pitch: number } {
	const half = Math.tan((fovOn(fov, wide / high) * Math.PI) / 360);
	const right = ((x / wide) * 2 - 1) * half * (wide / high);
	const up = (1 - (y / high) * 2) * half;
	const [s, c, a, b] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
	// Ahead, to the right and up, each in the city's east, height and south.
	const [dx, dy, dz] = [
		s * b + c * right - s * a * up,
		a + b * up,
		-c * b + s * right + c * a * up
	];
	return { yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}
