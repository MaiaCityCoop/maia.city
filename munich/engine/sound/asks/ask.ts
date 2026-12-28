// How a part of the city is asked what sounds: with the listener and the second, once a frame. The
// answer is a function of the second alone, so a film sounds the same whenever it is played.
import type { Layer } from '../../../film/types';
import type { Air } from '../../part';
import type { Source } from '../sources';

export type Here = {
	/** The listener's place in the city, metres; `y` as the camera's, `above` over the street. */
	x: number;
	y: number;
	z: number;
	above: number;
	time: number;
	air: Air;
	/** True below the street. */
	below: boolean;
	/** True inside a building. */
	inside: boolean;
	/** Whether a layer of the city stands in the picture; a film may show a bare map. */
	shows(layer: Layer): boolean;
};
export type Say = (source: Source) => void;
export type Ask = (here: Here, say: Say) => void;

/** Metres from the listener to a place. */
export const farFrom = (here: Here, x: number, y: number, z: number) =>
	Math.hypot(x - here.x, y - here.y, z - here.z);

/** Decibels to take off near the end of earshot, so that nothing ever breaks off. */
export const fadeAt = (far: number, ear: number) => -34 * Math.max(far / ear - 0.6, 0) * 2.5;

/**
 * Spares looking at whoever is much too far away: what is 800 m off and heard from 300 cannot be
 * heard for as long as both need to come nearer. Told after every look how many metres to spare.
 */
export class Spare {
	/** How far all have come so far, and how far they will have when each is to be looked at. */
	private gone = 0;
	private readonly until: Float64Array;
	private readonly last = { x: 0, z: 0, time: Number.NaN };

	constructor(
		count: number,
		/** Metres a second they move at most. */
		private readonly fast: number
	) {
		this.until = new Float64Array(count);
	}

	begin({ x, z, time }: Here): void {
		const { last } = this;
		const moved = Math.hypot(x - last.x, z - last.z) + Math.abs(time - last.time) * this.fast;
		this.gone += Number.isNaN(moved) ? 0 : moved;
		last.x = x;
		last.z = z;
		last.time = time;
	}

	/** Whether number `i` may be near enough by now. */
	due(i: number): boolean {
		return this.gone >= this.until[i]!;
	}

	keep(i: number, metres: number): void {
		this.until[i] = this.gone + Math.max(metres, 0);
	}
}
