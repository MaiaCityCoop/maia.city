// More cuts of the street: thin and grey hair of the old, a set perm, shorn heads, children. Those
// in MORE grow like all others (hair.ts); those in THIN lie on a shell that says anew where hair
// begins (hair-old.ts).
import type { Cut } from './hair-cuts';

const man = { wild: 0.35, steps: 4, nape: 0.012, tufts: 380, wide: 0.0105 } as const;

export const MORE: Record<string, Cut> = {
	// Set in small waves, short, light and full: the hair of many old women.
	perm: {
		...{ ...man, flow: 'back', top: 0.06, side: 0.05, nape: 0.035, high: 0.034, beside: 0.021 },
		...{ rise: 0.8, curl: 0.0075, wave: 0.034, wild: 0.5, steps: 7, tufts: 290, wide: 0.014 }
	},
	// To the chin, thinner than a young bob, tucked behind the ears.
	chin: {
		...{ flow: 'parted', part: -0.026, top: 0.3, side: 0.3, nape: 0.2, to: 1.56, high: 0.014 },
		...{ beside: 0.011, wild: 0.2, steps: 8, tufts: 160, wide: 0.0165, curl: 0.002, wave: 0.12 }
	},
	// Children: fine, straight, cut round with a fringe; or grown out and never combed.
	bowl: {
		...{ ...man, flow: 'ahead', top: 0.085, side: 0.05, nape: 0.028, high: 0.017, beside: 0.011 },
		...{ fringe: 0.055, rise: 0.35, wild: 0.18, steps: 6, tufts: 300, wide: 0.0135 }
	},
	childFringe: {
		...{ flow: 'parted', part: 0, top: 0.4, side: 0.4, nape: 0.4, to: 1.47, high: 0.018 },
		...{ beside: 0.013, wild: 0.16, steps: 8, tufts: 170, wide: 0.0165, fringe: 0.075 }
	},
	mop: {
		...{ ...man, flow: 'aside', part: 0.02, top: 0.1, side: 0.065, nape: 0.045, high: 0.026 },
		...{ beside: 0.016, fringe: 0.045, rise: 0.6, curl: 0.003, wave: 0.06, wild: 0.6 },
		...{ steps: 6, tufts: 290, wide: 0.0135 }
	}
};

/** Hair on a shell: what is left of it, and how. */
export type Thin = {
	/** Metres hair has gone back at the temples and at the forehead, and round how wide a crown. */
	temples: number;
	front: number;
	crown: number;
	/** Metres long on top and at the sides; 0 is shaved, and only the shade of it is left. */
	top: number;
	side: number;
	tufts: number;
	/** How much of the shade of its roots a shaved head shows, 0 to 1. */
	roots: number;
};
export const THIN: Record<string, Thin> = {
	// A wreath from ear to ear, and a bald crown.
	wreath: { temples: 0.2, front: 0.2, crown: 0.2, top: 0, side: 0.027, tufts: 400, roots: 1 },
	// Gone back over both temples, thin on top, a bare spot at the crown.
	receding: {
		temples: 0.034,
		front: 0.012,
		crown: 0.026,
		top: 0.045,
		side: 0.017,
		tufts: 330,
		roots: 1
	},
	// Shaved, with the shade of the wreath that would grow; and shorn to three millimetres.
	shaved: { temples: 0.2, front: 0.2, crown: 0.2, top: 0, side: 0, tufts: 0, roots: 0.34 },
	shorn: { temples: 0.014, front: 0.004, crown: 0, top: 0.0045, side: 0.004, tufts: 0, roots: 0.92 }
};

/** Which of them somebody has, as their row of the table says it: 0 is none of these. */
export const thinNumber = (name: string) => Object.keys(THIN).indexOf(name) + 1;
/** Of all heads: metres that the whole of the scalp's field stands for, how high the wreath reaches,
 * and the middle of the crown, where hair goes first. */
export const BARE = { field: 0.12, rim: 1.7, crown: [0, 1.752, 0.05] } as const;

/** The numbers these have among the styles of short and long hair, after those of models/styles.ts. */
export const EXTRA: Record<string, readonly string[]> = {
	short: ['receding', 'shaved', 'shorn', 'perm', 'bowl', 'mop'],
	long: ['chin', 'behind'],
	fringe: ['childFringe']
};
/** Children's foreheads are fuller than the skull all cuts are made on: these keep clear of them. */
export const OF_CHILDREN = new Set(['bowl', 'mop', 'childFringe']);
