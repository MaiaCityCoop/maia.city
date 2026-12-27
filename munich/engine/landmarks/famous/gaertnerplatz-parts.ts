// What the parts of the Gärtnerplatztheater share: its colours, its floors and its windows.
import { entablature } from '../kit/classic';
import type { Clay, V2 } from '../kit/clay';
import type { Glazing } from '../kit/openings';
import { box } from '../kit/shapes';
import { PANES, skin } from '../kit/skins';

export const WALL = skin('plaster', 0xecd9ae);
export const TRIM = skin('plain', 0xefe6d3);
export const BASE = skin('rustic', 0xe2d2b4);
export const STEP = skin('ashlar', 0xb9b2a4);
export const FIELD = skin('plaster', 0xdcc79a);
export const SHEET = skin('copper', 0x8b968f);
export const GLASS: Glazing = {
	glass: PANES,
	lights: 2,
	bars: [0.58],
	frame: TRIM,
	deep: 0.42,
	bar: 0.1
};

/** Metres over the pavement: the first floor, the foot of the entablature, the eaves. */
export const [FIRST, ORDER, TOP] = [6.4, 14.7, 16.5];
/** Half the porch's width, how far it stands out before the wings, and its floor. */
export const [HALF, OUT, FLOOR] = [5.55, 6.2, 0.75];

/** The entablature over a front `w` wide; the skyline sees a pale band with an edge. */
export function crown(c: Clay, x0: number, x1: number): void {
	if (c.detail) entablature(c, [x0, x1], ORDER, TOP - ORDER, 0.6, TRIM, 0.05);
	else box(c, [(x0 + x1) / 2, ORDER, 0.1], [x1 - x0, TOP - ORDER, 0.5], TRIM, 'n e w');
}

/** The walls of the wedge, from the porch's western corner round the back to its eastern one. */
export const WEST: V2 = [11.3, -4.9];
export const EAST: V2 = [-10.2, -5.4];
export const BACK: V2[] = [
	[37.6, -74.7],
	[39.5, -79.7],
	[24.4, -85.4],
	[0.1, -95.2],
	[-24, -85.2],
	[-21.2, -78.1],
	[-11.2, -82],
	[-10.7, -74.1],
	[-18.4, -70.7],
	[-16.5, -65.7],
	[-31, -60.2]
];
export const BEND: V2 = [-26.2, -47.6];
