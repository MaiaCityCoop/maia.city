// Whoever moves before the city is there. They have the heights and the walls of the houses around
// them, which come tile by tile, and so they walk and fly as ever; nothing drives yet, no door is
// open. When the whole city stands, whoever moves through that (engine/move) goes on where this one
// is: same place, same look, same stride (`goesOn`).
import type { Walls } from '../../../city/outlines';
import type { Air } from '../../part';
import { type Mover, newMover, stand, step, type Town } from '../../move/mover';
import { type Indoors, Space } from '../../move/space';
import { newTouch } from '../../move/solids';
import type { Cam, Wish } from '../../move/wish';
import { type View, WALK } from '../../zoom';

/** The city as far as it is there. */
export type Bare = {
	height(x: number, z: number): number;
	air: Air;
	walls?: Pick<Walls, 'roof' | 'blocks'>;
};

const near = newTouch();

export class Walker {
	readonly mover: Mover;
	readonly town: Town;

	/** `room` answers for the walls of the houses near by. */
	constructor(
		private readonly city: Bare,
		view: View,
		room: Indoors
	) {
		const space = new Space((x, z) => city.height(x, z), [], undefined, []);
		space.enter(room);
		this.town = { space, walls: city.walls as Walls, air: city.air, rides: [], yards: [] };
		this.mover = newMover({ ...view });
		const { x, z, yaw, tilt } = view;
		if (view.zoom < WALK) stand(this.mover, x, space.height(x, z), z, yaw, tilt);
	}

	step(wish: Wish, dt: number, time: number): Cam {
		this.town.air = this.city.air;
		// Nobody has a drone in the pocket yet, and nothing to get into.
		wish.act = false;
		const cam = step(this.mover, wish, dt, time, this.town);
		this.mover.hint.does = '';
		return cam;
	}

	/** Nothing of theirs is drawn. */
	update(): void {}

	/** How close the picture may begin: beside a wall at arm's length. */
	get lens(): number {
		const { mover: m, town } = this;
		if (m.view.zoom >= WALK) return 0.3;
		return town.space.nearest(m.cam, 0.9, near) ? 0.12 : 0.3;
	}
}

/** Puts one mover where another one is, in the middle of their step. */
export function goesOn(to: Mover, from: Mover): void {
	const { calm } = to;
	Object.assign(to, from, { calm });
}
