/** What a corner is painted with: a colour of its wearer, or a fixed one from 8 on. */
export const PAINT = {
	skin: 0,
	hair: 1,
	top: 2,
	bottom: 3,
	shoe: 4,
	shirt: 5,
	bag: 6,
	accent: 7,
	black: 8,
	steel: 9,
	white: 10,
	glass: 11,
	/** The top's colour with a strip of shirt where its front is open. */
	open: 12,
	/** An eyeball: it lies behind the lids, which the paint of the skin opens. */
	eye: 13
} as const;

/**
 * How near a model is meant to be seen: `closest` within arm's reach, true for a few steps, false
 * for the width of a street.
 */
export type Fine = boolean | 'closest';

/** What a corner's mark tells the shader, as whole numbers over MARKS. */
export const MARKS = 8800;
export const FACE_MARK = { man: 1, old: 2, eyes: 4 } as const;
