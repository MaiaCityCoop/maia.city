// New clothes for everybody when the season changes. To choose them for the whole city takes longer
// than a phone may take for a picture, so there it goes on beside the pictures, and then all of them
// change in one and the same.
import { Vector3 } from 'three';
import type { Season } from '../../film/types';

/** Milliseconds of a picture that may go into it. */
const SHARE = 2;
/** Metres from one picture to the next that nobody goes: there a story has cut to another place. */
const CUT = 40;

export class Seasons<T> {
	private work?: Iterator<unknown, T>;
	/** From where they were seen last: at first from nowhere. */
	private readonly eye = new Vector3(Number.POSITIVE_INFINITY);

	constructor(
		/** Chooses for a season, piece by piece; what it returns is what everybody has on then. */
		private readonly choose: (season: Season) => Iterator<unknown, T>,
		/** Whether the picture has to go on meanwhile. */
		private readonly patient: boolean,
		private season: Season = 'summer',
		private readonly clock: () => number = () => performance.now()
	) {}

	/** One picture from `eye`, `dt` seconds after the last: what everybody has on from now on, if it is
	 * new. After a cut they are shown at once as they belong there, and so they are in the first. */
	turn(season: Season, dt: number, eye: Vector3): T | undefined {
		if (season !== this.season) this.work = this.choose((this.season = season));
		const waits = this.patient && dt > 0 && this.eye.distanceTo(eye) < CUT;
		const until = waits ? this.clock() + SHARE : Number.POSITIVE_INFINITY;
		this.eye.copy(eye);
		while (this.work) {
			const { done, value } = this.work.next();
			if (done) {
				this.work = undefined;
				return value;
			}
			if (this.clock() >= until) return undefined;
		}
		return undefined;
	}
}
