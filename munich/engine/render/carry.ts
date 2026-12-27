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

/** What suits the city around one place (engine/pocket.ts), and the smallest one. */
const RUNGS: Record<Rung, Readonly<Carry>> = {
	pocket: { ...LIGHT, stone: 256, person: 16, shade: 1024 },
	bare: { side: 128, heights: 512, stone: 128, painted: 0.25, person: 16, shade: 512 }
};

/** What the city on this page is built to. */
export const carry: Carry = { ...FULL };

/** To be called before the city is built. */
export function lighten(light: boolean, rung?: Rung): void {
	Object.assign(carry, rung ? RUNGS[rung] : light ? LIGHT : FULL);
}
