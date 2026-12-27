// What somebody can see of the traffic. A car may only vanish, appear or become another one where
// no eye is on it: far away, behind a house, or well outside the picture.
import type { Walls } from '../../city/outlines';
import { type Cam, newCam, swing } from '../move/wish';

/** Metres from which one car is like another, and a few pixels long. */
const FAR = 230;
/** Radians to either side of the middle of the picture that count as seen. */
const WIDE = 1.02;
/** Nearer than this its shadow and its noise are noticed whichever way one looks. */
const CLOSE = 7;
/** Metres between two questions whether a house is in between. */
const STEP = 5;

export class Eyes {
	readonly cam: Cam = newCam();
	/** Nobody has looked yet. */
	private blind = true;

	constructor(private readonly walls?: Walls) {}

	look(cam: Cam): void {
		Object.assign(this.cam, cam);
		this.blind = false;
	}

	/** Whether something of a car's size at a place is seen. */
	sees(x: number, z: number): boolean {
		if (this.blind) return false;
		const { cam } = this;
		const [dx, dz] = [x - cam.x, z - cam.z];
		const d = Math.hypot(dx, dz);
		if (d < CLOSE) return true;
		// From above, one sees farther: what counts is how large it is in the picture.
		if (d > FAR && cam.y < 400) return false;
		if (Math.abs(swing(cam.yaw, Math.atan2(dx, -dz))) > WIDE + 3 / d) return false;
		return this.from(cam.x, cam.y, cam.z, x, z);
	}

	/** Whether no house stands between an eye anywhere and a place, and it is not too far. */
	from(ex: number, ey: number, ez: number, x: number, z: number): boolean {
		const [dx, dz] = [x - ex, z - ez];
		const d = Math.hypot(dx, dz);
		if (d > FAR && ey < 400) return false;
		for (let s = STEP; s < d - 3; s += STEP) {
			const roof = this.walls?.roof(ex + (dx * s) / d, ez + (dz * s) / d) ?? null;
			// The line of sight sinks to the car's roof; a house has to be higher than that.
			if (roof !== null && roof > ey - (0.5 * s) / d + 1.5) return false;
		}
		return true;
	}
}
