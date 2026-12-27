// How far a small city reaches (engine/pocket.ts), for the parts that are built in it: whoever draws
// something all over the city asks here how much of it. It knows no part, so every part may ask.

/** 'pocket' is what a phone opens; 'bare' is the least that is still Munich, for one that closed it. */
export type Rung = 'pocket' | 'bare';
/** Which small city, and where it was opened. */
export type Small = { rung: Rung; x: number; z: number };

/** Metres up to which the rivers are water one can wade in; farther off they are painted. */
export const WET: Record<Rung, number> = { pocket: 1300, bare: 700 };
/** Metres up to which trees, lamps and benches stand; a wood farther off is green ground. */
export const GROWN: Record<Rung, number> = { pocket: 1000, bare: 600 };
/** Metres up to which houses stand; from the street the first row hides the others anyway. */
const BUILT: Record<Rung, number> = { pocket: 1300, bare: 900 };
/** Metres up to which the pavements have kerbs; farther off the ground is as a computer shows it
 * from afar. */
const KERBED: Record<Rung, number> = { pocket: 800, bare: 400 };

const beyond =
	(metres: Record<Rung, number>) =>
	(small: Small | undefined) =>
	(x: number, z: number): boolean =>
		!!small && Math.hypot(x - small.x, z - small.z) > metres[small.rung];
/** Whether a plant or a lamp, a house, or a kerb is too far away for a small city. */
export const [tooFar, unseen, flat] = [beyond(GROWN), beyond(BUILT), beyond(KERBED)];
