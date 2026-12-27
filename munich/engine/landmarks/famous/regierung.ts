// The Regierung von Oberbayern on Maximilianstrasse, 1856-1864 by Friedrich Bürklein: 172 m of
// pale terracotta in the style King Maximilian II had invented for his street. Metres from the
// middle of the front (x to the east, z out over the forum); the house lies behind at negative z.
import type { HeightAt } from '../../../city/height';
import type { Clay, V2 } from '../kit/clay';
import type { Famous } from './index';
import { corner, joint, middle, stairs, wing } from './regierung-parts';

const MIDDLE: V2 = [776.95, -106.35];
/** How far the front turns from due east, clockwise. */
const TURN = 0.2671;

function make(c: Clay, ground: HeightAt): void {
	const y = ground(770, -100);
	c.flood = { ground: y, reach: 30, level: 0.8 };
	c.at(MIDDLE[0], y, MIDDLE[1], TURN, () => {
		wing(c, { x0: -41.1, x1: -10.4, front: -1.6, back: -20.1, axes: 6, main: true });
		wing(c, { x0: 10.4, x1: 41.1, front: -1, back: -19.5, axes: 6, main: true });
		wing(c, { x0: -71.1, x1: -48.5, front: -2, back: -16.4, axes: 4, main: false });
		wing(c, { x0: 47.9, x1: 70.5, front: -0.7, back: -14.1, axes: 4, main: false });
		middle(c);
		joint(c, { x0: -48.5, x1: -41.1, front: -7, back: -24.2 });
		joint(c, { x0: 41.1, x1: 47.9, front: -6, back: -22.7 });
		stairs(c, -45, -4.2);
		stairs(c, 44.5, -2.9);
		corner(c, { x0: -86.7, x1: -71.1, front: 1.2, back: -19.7 }, false);
		corner(c, { x0: 70.5, x1: 85.2, front: 1.8, back: -14.1 }, true);
	});
}

export const regierung: Famous = {
	model: { name: 'Regierung von Oberbayern', at: [777, -112], reach: 92, near: 90, make },
	patch: {
		name: 'Regierung von Oberbayern',
		// The front alone: the office wings around the yards behind it are plain houses.
		ring: [
			[695, -128],
			[706, -146],
			[812, -116],
			[862, -98],
			[858, -85],
			[815, -94]
		]
	}
};
