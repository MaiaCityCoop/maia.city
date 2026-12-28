// How far a grown bank's turf is drawn. For the picture of all water at once and for its tiles.

/** Metres a gentle bank's turf is drawn on inland. The map's land ends up to this far before the
 * river's own outline, and in between one saw a strip of the map's water in the lawn. */
export const TURF = 0.6;
/** The same for a bank of so many metres inland for each metre of rise; none on a steep one, and
 * none on brooks, where paths run close by. `swing` is above a half on the Isar alone. */
export const turfOf = (bank: number, swing: number): number =>
	swing > 0.5 ? TURF * clamp((bank - 0.9) / 0.2, 0, 1) : 0;
const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);
