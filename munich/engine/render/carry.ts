// How much a machine is given to carry. A phone shares one small memory between the page, the
// graphics card and everything else that is open; when it is full, the browser throws the page out
// without a word. So the city is built lighter there from the start: a later step of the governor
// could only draw less of it, not give back what lies on the card already.

import type { Rung } from '../small';

export type Carry = {
	/** The longest side of a picture that has smaller copies of itself; larger ones are halved. */
	side: number;
	/** Pixels along one side of the map of heights that tells how much sky a street sees. */
	heights: number;
	/** The same for the stones, wood and metals of engine/materials. */
	stone: number;
	/** Share of the usual width and height for pictures the card paints itself: the far trees, the
	 * skin and the cloth of one's own body. */
	painted: number;
	/** Pixels in the width of one far person's picture. */
	person: number;
	/** Pixels along one side of a shadow map at most, whatever the grade asks for. */
	shade: number;
};

export const FULL: Readonly<Carry> = {
	side: 4096,
	heights: 2048,
	stone: 1024,
	painted: 1,
	person: 32,
	shade: 2048
};
export const LIGHT: Readonly<Carry> = {
	side: 256,
	heights: 1024,
	stone: 512,
	painted: 0.5,
	person: 24,
	shade: 1536
};

/** What suits the city around one place (engine/pocket.ts), and the smallest one. Shadows and the map
 * of heights an eighth coarser than a phone could draw them make room for the trams at Isartor. */
const RUNGS: Record<Rung, Readonly<Carry>> = {
	pocket: { ...LIGHT, heights: 896, stone: 256, person: 16, shade: 896 },
	bare: { side: 128, heights: 512, stone: 128, painted: 0.25, person: 16, shade: 512 }
};

/** What drives, and where it stops. Whoever has the whole city has all of this too, light or not. */
export type Roads = {
	/** Share of the usual width and height for what is written: where trams go, times at a stop. */
	written: number;
	/** The stops nearest to the eye whose sheets can be read; each has a picture of its own. */
	sheets: number;
	/** The finest degree of detail a car is built in. The first one, 0, is for whoever stands beside
	 * it before a large screen, and weighs four times as much as all others together. Whoever has it
	 * also has the insides of cars on the card before one of them stops. */
	finest: 0 | 1;
};
const WHOLE: Readonly<Roads> = { written: 1, sheets: 4, finest: 0 };
/** A small city had no streets with anything on them until they weighed as little as this. */
const SMALL: Readonly<Roads> = { written: 0.5, sheets: 2, finest: 1 };

/** What the city on this page is built to. */
export const carry: Carry = { ...FULL };
export const roads: Roads = { ...WHOLE };

/** To be called before the city is built. */
export function lighten(light: boolean, rung?: Rung): void {
	Object.assign(carry, rung ? RUNGS[rung] : light ? LIGHT : FULL);
	Object.assign(roads, rung ? SMALL : WHOLE);
}
