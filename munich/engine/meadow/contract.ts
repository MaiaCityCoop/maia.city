// The one question the grass asks about the ground: what is green here, and what has been done to
// it? Whoever owns a piece of ground answers with one small pure function of place, and blades,
// flowers and the ground's own colour all follow from that answer, so none of them can disagree.
//
//   const lawnAt: GreenAt = (x, z, out) => {
//     bare(out);                       // no green
//     out.edge = metresInside(x, z);   // positive on the grass
//     out.meadow = 1;                  // which mixture grows here
//     out.wear = trodden(x, z);
//     return out;
//   };
//   const meadow = buildMeadow({ green: lawnAt, height });

/** What stands on one spot. Everything but `edge` and `mow` runs from 0 to 1. */
export type Green = {
	/** Metres to the border of the green, positive on it. Beyond two metres only the sign counts. */
	edge: number;
	/** 0 never stepped on, 0.5 short and yellow, 1 bare earth. */
	wear: number;
	/** 0 dry ground, 1 the wet foot of a bank. */
	damp: number;
	/** 0 open sky, 1 at the trunk of an old tree with a dense crown. */
	shade: number;
	/** Which mixture: all three at 0 is a short city lawn. */
	meadow: number;
	flowers: number;
	bank: number;
	/** The way a mower drove, in radians from east towards south; null where nobody mows lines. */
	mow: number | null;
};

/** Fills in and returns `out`; it must not keep it, and a place must always answer the same. */
export type GreenAt = (x: number, z: number, out: Green) => Green;

/** Nothing green for as far as it matters. */
export function bare(out: Green): Green {
	out.edge = -REACH;
	out.wear = out.damp = out.shade = out.meadow = out.flowers = out.bank = 0;
	out.mow = null;
	return out;
}
export const nothing = (): Green => bare({} as Green);

/** `edge` is told up to this many metres to both sides of the border. */
export const REACH = 2;

/** The four mixtures. Heights are of the leaves in June, in metres; seasons scale them. */
export const KINDS = {
	/** Mown every other week: Hofgarten, squares, verges, yards. */
	lawn: { tall: 0.036, uneven: 0.35, wide: 0.0034, stalks: 0, litter: 0.35 },
	/** The big park meadows: cut a few times a year, sat on all summer. */
	meadow: { tall: 0.075, uneven: 0.75, wide: 0.0038, stalks: 0.02, litter: 0.5 },
	/** A sown strip of wild flowers, cut once in autumn. */
	flowers: { tall: 0.4, uneven: 0.5, wide: 0.0036, stalks: 0.05, litter: 0.3 },
	/** Where nobody mows: tussocks and sedge down to the water. */
	bank: { tall: 0.34, uneven: 0.9, wide: 0.0052, stalks: 0.05, litter: 0.6 }
} as const;
export type Kind = keyof typeof KINDS;
