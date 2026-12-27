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
/** Of clothes on the trunk. */
export const TRUNK_MARK = {
	...({ woman: 1, gown: 2, trunk: 4, collar: 8, tucked: 16, down: 32 } as const),
	/** Of measured tops only: a front with lapels, one with a zip, and a knitted one with ribs. */
	...({ lapel: 64, zip: 128, knit: 256 } as const)
} as const;
/** Of sleeves; whose they are and what they belong to is known from their wearer. */
export const SLEEVE_MARK = { short: 8, thick: 16 } as const;
/** Of trouser legs, and of tights, which have neither folds nor seams. */
export const LEG_MARK = { slim: 1, wide: 2, tights: 8 } as const;
/** Of a head: whose it is, whether its lids are cut open, and what single corners belong to: the
 * upper lid that closes, the lashes, the wet edge of a lid, the jaw that moves when one speaks,
 * the ears. */
export const FACE_MARK = {
	man: 1,
	old: 2,
	eyes: 4,
	child: 8,
	lid: 16,
	jaw: 32,
	edge: 64,
	lash: 128,
	ear: 256,
	/** The measured head: lips, brows and the line of the hair lie where its skin says (vLock). */
	measured: 1024,
	/** Behind the lips of a measured head: the hollow of the mouth and its teeth. */
	inside: 2048
} as const;
/** Of the skin of a hand. */
export const HAND_MARK = { nail: 512 } as const;
/** Of hair: even numbers. How it is combed (0 any way), which skin of the volume from the scalp
 * outward, 0 to 3, on which side the parting is, and how curly it is, 0 to 3. */
export const COMB_MARK = { kind: 2, shell: 16, part: 64, curl: 256 } as const;
/** Marks of what has the accent's colour: a knitted hat, a printed bag. */
export const KNITTED = 1;
export const PRINTED = 2;
/** Of hats on the measured skull (measured/hats.ts): what look/hats.glsl.ts paints on them. */
export const HAT = { knit: 11, panels: 3, peak: 5, straw: 7, tweed: 9 } as const;
/** Added to what a corner of an arm says when its hand wears a glove. */
export const GLOVED = 16384;
/** Times 1 to 4 added to the marks of a head: its hair is thin, gone or clipped (look/bald.glsl.ts). */
export const SCALPED = 32768;
