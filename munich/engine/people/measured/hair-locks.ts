// The locks of hair that are painted once and laid on every card: their names in the order of the
// layers of the picture (look/strand-paint.ts), and how a card says which one it carries.

/** What each layer holds. A card is one lock, seen from its root to its tips. */
export const LOCKS = [
	// Long hair: full to its edges; then thinner, with gaps; and its ends, cut or grown out.
	...(['long', 'longB', 'loose', 'looseB'] as const),
	// Short hair: many tips of many lengths. The first are the fullest.
	...(['short', 'shortB', 'shortC', 'wisps'] as const),
	...(['wave', 'waveB'] as const),
	// Curls: open ones, and small ones that lie close.
	...(['curl', 'curlB', 'tight', 'tightB'] as const),
	// Single hairs that stand off, and the ground on which all others lie, without a seam.
	...(['single', 'ground'] as const)
] as const;
export type Lock = (typeof LOCKS)[number];

/** Metres that one round of the ground is wide and long. */
export const GROUND = { wide: 0.03, tall: 0.075 } as const;

/**
 * What the mark of a card says: odd, so that no older hair is meant; its lock; and a number of its
 * own. All of them stay below the numbers of beards (beard-field.ts).
 */
export const CARD = { own: 1, under: 2, lock: 4, tone: 64 } as const;
/** So many tones there are for hair that grows on the head; those above are of hair that is tied. */
export const TONES = { free: 100, all: 120 } as const;

export const cardCode = (lock: Lock, tone: number): number =>
	CARD.own + CARD.lock * LOCKS.indexOf(lock) + CARD.tone * (tone % TONES.all);
