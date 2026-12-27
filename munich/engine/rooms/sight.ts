// Whether a door can be on the screen: told by its four corners, for just behind a door any ball
// around it would hold the eye, and the whole city would be drawn at its back.
import { type Matrix4, Vector4 } from 'three';
import type { Door } from './contract';

const corner = new Vector4();
const outside = new Uint8Array(5);

/** `seen` leads from the room's own metres to the screen. */
export function inSight({ at, out, w, h }: Door, seen: Matrix4): boolean {
	outside.fill(0);
	for (let k = 0; k < 4; k++) {
		const side = (k & 1 ? 0.5 : -0.5) * w;
		corner.set(at[0] + out[1] * side, at[1] + (k & 2 ? h : 0), at[2] - out[0] * side, 1);
		corner.applyMatrix4(seen);
		if (corner.x < -corner.w) outside[0]!++;
		if (corner.x > corner.w) outside[1]!++;
		if (corner.y < -corner.w) outside[2]!++;
		if (corner.y > corner.w) outside[3]!++;
		if (corner.w <= 0) outside[4]!++;
	}
	// Hidden for sure only when all four lie beyond the same edge.
	return !outside.includes(4);
}
