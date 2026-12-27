// The arithmetic of a real lens: which angle a focal length sees, how wide a point is drawn that is
// not in focus, and how far the depth of what still looks sharp reaches. Distances are in metres,
// everything on the film in millimetres.

/** The picture on the film: 36 mm wide, as every lens is named after, cut to 16 by 9. */
export const GATE = { wide: 36, high: 20.25 } as const;
/** Pictures a second. */
export const FPS = 24;

const RAD = Math.PI / 180;

/** Degrees from the picture's lower edge to its upper one, as three counts them. */
export const fovOf = (mm: number) => (2 * Math.atan(GATE.high / 2 / mm)) / RAD;
export const mmOf = (fov: number) => GATE.high / 2 / Math.tan((fov / 2) * RAD);

/** Millimetres a point endlessly far away is wide on the film. */
const widest = (mm: number, stop: number, sharp: number) =>
	(mm * mm) / (stop * Math.max(sharp * 1000 - mm, 1));

/** The circle a point `at` metres away is drawn as, below 0 in front of what is sharp. */
export const confusion = (mm: number, stop: number, sharp: number, at: number) =>
	widest(mm, stop, sharp) * (1 - sharp / at);

/** The nearest and the farthest metre whose circle is no wider than `most`. */
export function sharpBetween(mm: number, stop: number, sharp: number, most = 0.03) {
	const wide = widest(mm, stop, sharp);
	return [sharp / (1 + most / wide), wide > most ? sharp / (1 - most / wide) : Infinity] as const;
}

/** The radius of a point endlessly far away, as a share of the picture's height. */
export const farBlur = (mm: number, stop: number, sharp: number) =>
	widest(mm, stop, sharp) / 2 / GATE.high;

/** From one distance to another as a focus ring turns: evenly in one over the distance. */
export const pull = (from: number, to: number, share: number) =>
	1 / (1 / from + (1 / to - 1 / from) * share);

/**
 * Seconds the shutter is open for each picture. A page that shows sixty of them a second leaves it
 * open for less, or what moves would smear from one picture into the next.
 */
export const openFor = (shutter: number, frame = 1 / FPS) =>
	(shutter / 360) * (frame > 0 ? Math.min(frame, 1 / FPS) : 1 / FPS);
