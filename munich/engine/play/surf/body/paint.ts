// What a corner of a body is painted as. The shader knows each of them; colours come from the row
// of whoever wears it.
export const PAINT = {
	/** Tight skin: neoprene down to the cuffs of the suit, bare beyond them. */
	suit: 0,
	head: 1,
	hand: 2,
	foot: 3,
	/** Hair as a cap over the skull, and as strands. */
	hair: 4,
	strand: 5,
	/** Jersey, denim or canvas, shoes. */
	top: 6,
	bottom: 7,
	shoe: 8,
	cap: 9,
	board: 10,
	/** Fins, straps, frames of glasses. */
	dark: 11,
	phone: 12,
	lens: 13,
	cord: 14,
	fur: 15,
	/** Bare arms and legs under short clothes. */
	bare: 16,
	metal: 17,
	/** The beam to sit on. */
	wood: 18
} as const;
