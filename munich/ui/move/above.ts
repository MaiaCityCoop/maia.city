// Hands what the fingers do on to whoever moves the eye: a pinch to the one zoom, the point that
// was touched to the hold on the city, two taps to the way down.
import { dive } from '../../engine/move/flight';
import { glides, newGrip } from '../../engine/move/grip';
import { type Mover, scroll, type Town } from '../../engine/move/mover';
import { pinched, WALK } from '../../engine/zoom';
import type { Hands } from './hands';

/** The picture's size in the pixels fingers are told in. */
export type Sheet = { clientWidth: number; clientHeight: number };

/** Some metres over the heads. */
const DOWN = 0.3;

/** Once a frame, before the step. */
export function reaches(m: Mover, hands: Hands, town: Town, sheet: Sheet): void {
	const { clientWidth: wide, clientHeight: high } = sheet;
	const aspect = wide / Math.max(high, 1);
	const across = (x: number) => (x / wide) * 2 - 1;
	const up = (y: number) => 1 - (y / high) * 2;
	const { grip, place } = hands;
	if (hands.apart !== 1) scroll(m, pinched(m.aim, hands.apart) - m.aim, town);
	if (hands.fresh && grip) {
		m.flight = null;
		m.grip = newGrip(across(grip.x), up(grip.y), aspect);
	}
	if (!grip) m.grip = null;
	else if (m.grip && !hands.down) glides(m, m.grip, across(grip.x), up(grip.y));
	else if (m.grip) Object.assign(m.grip, { x: across(grip.x), y: up(grip.y), aspect });
	// Nobody stays hanging a step over the pavement: either one stands or one hovers. And whoever
	// has come this low with a pinch wants to be in the street.
	if (hands.parted && m.way === 'foot' && m.aim < (hands.inwards ? DOWN : WALK)) m.aim = 0;
	if (place) dive(m, across(place.x), up(place.y), aspect, town);
}
