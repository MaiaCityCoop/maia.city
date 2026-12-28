// A wish for something whose place comes by itself and does not stand yet: the football ground from
// the other end of the city. One goes there first, over the plain houses that are everywhere, and is
// set down before the gate as soon as there is one.
import type { Wanted } from '../engine/guest/spots';
import type { At, Travel } from './travel';

/** Metres from the place beyond which somebody has gone on to somewhere else. */
const LEFT = 450;

export type Ways = {
	/** Whether the city has it at this moment. */
	has(wish: Wanted): boolean;
	/** Sets one down at it; false when there is no way to it right now. */
	takes(wish: Wanted): boolean;
	/** Over the place. */
	goes(x: number, z: number): void;
};

export class Sought {
	private wish?: { wanted: Wanted; at: At };

	constructor(
		private readonly travel: Pick<Travel, 'where'>,
		private readonly ways: Ways
	) {}

	/** Goes to where something will be; false if it is there already, or nowhere. */
	asks(wanted: Wanted): boolean {
		this.wish = undefined;
		const place = this.ways.has(wanted) ? undefined : this.travel.where(wanted);
		if (!place) return false;
		const [x, z] = place;
		this.wish = { wanted, at: { x, z } };
		this.ways.goes(x, z);
		return true;
	}

	/** Looks twice a second whether it stands by now, as long as one is there. */
	look(eye: At): void {
		const { wish, ways } = this;
		if (!wish) return;
		if (Math.hypot(eye.x - wish.at.x, eye.z - wish.at.z) > LEFT) this.wish = undefined;
		else if (ways.has(wish.wanted)) {
			this.wish = undefined;
			ways.takes(wish.wanted);
		}
	}
}
