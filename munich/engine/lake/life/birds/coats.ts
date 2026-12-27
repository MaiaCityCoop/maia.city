// What a bird wears, as data: patches of feathers laid like tiles from the tail to the bill, each
// painted by coat-paint.ts into a picture. Along the bird the picture runs from the tail's root (0)
// to the skull (1), across it from the middle of the back (0) to the middle of the belly (1); both
// sides of a bird share it.

export type Rect = { layer: number; x: number; y: number; w: number; h: number };

/** Patterns inside one feather. */
export const PATTERN = { plain: 0, waves: 1, scallop: 2, streak: 3, furrow: 4, bars: 5, quill: 6 };

export type Patch = {
	/** Where its feathers' tips lie: from tail to head, and from back to belly at either end. */
	u: readonly [number, number];
	v: readonly [readonly [number, number], readonly [number, number]];
	/** Metres: length and width of a feather, and how much of it the next one leaves free. */
	long: number;
	wide: number;
	free: number;
	colour: number;
	/** Its seam: colour, and how much of the feather it takes. */
	seam?: number;
	rim?: number;
	/** The part along the shaft: colour and strength. */
	core?: number;
	deep?: number;
	/** Colour it turns to at the end towards the head. */
	into?: number;
	pattern?: number;
	/** How far feathers differ: in brightness, and out of line. */
	vary?: number;
	loose?: number;
	/** Degrees it points down towards the belly instead of straight to the tail. */
	slant?: number;
	/** On the spread wing the rows lie behind each other, not from tail to head. */
	behind?: boolean;
	/** How high it stands off its neighbours, 0 to 1. */
	lift?: number;
	/** Its end is cut straight, as on a goose's wing, instead of round. */
	square?: boolean;
};

/** One long feather, by the same words a patch uses. */
export type Quill = Pick<Patch, 'colour' | 'seam' | 'rim' | 'core' | 'deep' | 'pattern'>;

export type Coat = {
	/** Under everything, seen where no feather lies. */
	base: number;
	body: Rect;
	patches: readonly Patch[];
	head: { rect: Rect; base: number; patches: readonly Patch[] };
	/** The spread wing's upper side and under side: from the shoulder to the tip, front to back. */
	wing: { rect: Rect; base: number; patches: readonly Patch[] };
	under: { rect: Rect; base: number; patches: readonly Patch[] };
	/**
	 * Single long feathers in three strips of one picture, from root to tip: those that lie over the
	 * folded wing, those of the wing's end, and the tail's.
	 */
	quill: { rect: Rect; drape: Quill; tips: Quill; tail: Quill };
	/** Everything that is not feathers. */
	bill: { colour: number; tip: number; dark?: number; lower?: number };
	eye: { iris: number; ring: number };
	leg: number;
	/** Shimmer: on the head, and on the wing's mirror. 0 none. */
	sheen?: number;
};

/**
 * Places for all pictures of one kind in one layer, or in a share of its width: body on top, then
 * head and long feathers, then the wing from above and from below.
 */
export function packed(layer: number, x = 0, w = 1) {
	const at = (left: number, y: number, wide: number, h: number): Rect => ({
		layer,
		x: x + left * w,
		y,
		w: wide * w,
		h
	});
	return {
		body: at(0, 0, 1, 0.5),
		head: at(0, 0.5, 0.3, 0.125),
		quill: at(0.3125, 0.5, 0.6875, 0.125),
		wing: at(0, 0.625, 1, 0.1875),
		under: at(0, 0.8125, 1, 0.1875)
	};
}

/**
 * A patch in one line: where it lies (from and to along the bird, then across it at either end),
 * then length, width and what stays free of a feather, its colour, and whatever else it has.
 */
export const lay = (
	[u0, u1, a0, a1, b0, b1]: readonly [number, number, number, number, number, number],
	[long, wide, free]: readonly [number, number, number],
	colour: number,
	more: Partial<Patch> = {}
): Patch => ({
	...{
		u: [u0, u1],
		v: [
			[a0, a1],
			[b0, b1]
		]
	},
	...{ long, wide, free, colour },
	...more
});
