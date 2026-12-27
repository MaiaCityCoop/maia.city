// Lamps of black iron and glass: they hang in arcades and porches, or stand out from a wall on an
// arm. By day the glass is dull, at night it is what one finds the door by.
import type { Clay, V3 } from '../kit/clay';
import { limb } from '../kit/ornament';
import { box, polygon, prism } from '../kit/shapes';
import { PANES, skin } from '../kit/skins';

const IRON = skin('plain', 0x24262a);
const GLOW = { ...PANES, tint: [1, 0.68, 0.34] as const };

/** The lantern itself, its foot at the origin: six panes between thin posts under a small roof. */
function lantern(c: Clay): void {
	const ring = polygon(6, 0.17);
	prism(c, ring, 0.06, 0.5, GLOW);
	for (const [x, z] of ring) box(c, [x, 0.03, z], [0.025, 0.5, 0.025], IRON, 'up down');
	prism(c, polygon(6, 0.2), 0, 0.05, IRON, { top: IRON });
	prism(c, polygon(6, 0.24), 0.5, 0.72, IRON, { taper: 0.15 });
}

/** On a rod from the ceiling at `top` down to the lantern, which is `size` times 0.72 m high. */
export function hanging(c: Clay, [x, y, z]: V3, top: number, size = 1): void {
	if (!c.detail) return;
	c.at(x, y, z, 0, () => lantern(c), size);
	limb(c, [x, y + 0.7 * size, z], [x, top, z], 0.014, IRON, 1, 4);
}

/** On a curved arm out of a wall that looks along z. */
export function bracket(c: Clay, [x, y, z]: V3, size = 1): void {
	if (!c.detail) return;
	const make = () => {
		box(c, [0, -0.28, 0.02], [0.14, 0.4, 0.04], IRON, 'n');
		limb(c, [0, -0.2, 0.04], [0, -0.24, 0.3], 0.02, IRON, 1, 5);
		limb(c, [0, -0.24, 0.3], [0, 0, 0.42], 0.02, IRON, 1, 5);
		c.at(0, 0, 0.42, 0, () => lantern(c));
	};
	c.at(x, y, z, 0, make, size);
}
