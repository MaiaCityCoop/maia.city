// What the crowd looks at: the ball, and somebody who sits down among them.
import type { Vector3 } from 'three';
import { ballSide } from '../match/events';
import { EYES } from '../plan/places';
import { freeNear } from './folk';

type V3 = readonly [x: number, y: number, z: number];
/** Where the ball is at a second of the match, in the stadium's metres. */
export const watched: { at: (second: number) => V3 } = {
	at: (second) => [
		ballSide(second) * 46,
		0.3,
		20 * Math.sin(second * 0.21) + 9 * Math.sin(second * 0.53 + 1)
	]
};

/** An eye this near to that of a free place belongs to somebody who has taken it. */
const [BESIDE, ABOVE] = [0.35, 0.2];
/** Seconds until all heads have turned, and until the last looks away again. */
const [TURNED, OVER] = [0.6, 9];

/** Notices by the eye alone when a visitor takes a free place; nobody has to tell. */
export class Visitor {
	at: V3 = [0, -99, 0];
	private since = -99;
	private seat = '';

	/** How much the neighbours look over now, 0 to 1. */
	look(eye: Vector3, time: number): number {
		const free = freeNear(eye.x, eye.z, BESIDE);
		const here = free && Math.abs(eye.y - free.y - EYES[free.place.kind]) < ABOVE;
		if (!here) {
			this.seat = '';
			return 0;
		}
		const name = `${free.place.stand} ${free.place.row} ${free.place.n}`;
		if (name !== this.seat || time < this.since) [this.seat, this.since] = [name, time];
		this.at = [free.x, free.y, free.z];
		const on = time - this.since;
		return Math.min(on / TURNED, 1) * Math.min(Math.max((OVER - on) / 2, 0), 1);
	}
}
