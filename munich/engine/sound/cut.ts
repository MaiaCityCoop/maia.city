// Notices that the film has cut. A player lets its time run on while the picture jumps to another
// place, another weather or another hour, and nobody tells the ears; they must see it themselves.
import type { Air } from '../part';

/** Metres one may be carried between two frames, and metres a second on top, before it is a cut. */
const [STEP, FAST] = [8, 60] as const;
/** From high above, the same way sounds shorter: this share of the height comes on top. */
const HIGH = 0.08;
/** Seconds after a cut in which there cannot be another one: a long fast flight is not a cut a frame. */
const LEAST = 0.25;

type Eye = { x: number; y: number; z: number };

export class Cuts {
	private readonly was = { x: 0, y: 0, z: 0, above: 0, rain: 0, snow: 0, hour: 0 };
	private time = Number.NaN;
	private last = Number.NEGATIVE_INFINITY;

	/** Whether this moment has nothing to do with the one before. */
	at(time: number, { x, y, z }: Eye, above: number, { rain, snow, hour }: Air): boolean {
		const { was } = this;
		const gone = time - this.time;
		const way = Math.hypot(x - was.x, y - was.y, z - was.z);
		const hours = Math.abs(((hour - was.hour + 36) % 24) - 12);
		const leaps =
			way > STEP + FAST * Math.max(gone, 0) + HIGH * Math.min(above, was.above) ||
			Math.abs(rain - was.rain) > 0.2 ||
			Math.abs(snow - was.snow) > 0.2 ||
			hours > 0.3;
		// Nothing before it, back in time, or far ahead: somebody has moved the film itself.
		const moved = !(gone >= 0 && gone <= 1);
		const cut = moved || (leaps && time - this.last > LEAST);
		Object.assign(was, { x, y, z, above, rain, snow, hour });
		this.time = time;
		if (cut) this.last = time;
		return cut;
	}
}
