// To where a link leads, for somebody who is in the city already: nothing is loaded for it but what
// comes with every other step.
import { goTo } from '../engine/move/flight';
import type { Mover, Town } from '../engine/move/mover';
import { type View, WALK } from '../engine/zoom';

/** Puts somebody where a link was copied, and has them look the same way. */
export function arrives(m: Mover, { x, z, zoom, yaw, tilt }: View, town: Town): void {
	m.view = { ...m.view, zoom, yaw };
	goTo(m, x, z, town);
	if (zoom < WALK) return;
	m.view.tilt = tilt;
	m.aim = zoom;
}
