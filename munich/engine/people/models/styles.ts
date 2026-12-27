// Ways to cut and comb hair. A style says how low hair grows at every side of the head, how long
// it is on top and at the sides, which way it is combed and how it stands off.
import { between } from '../random';
import { soft } from './grow/field';

export type Comb = {
	/** The lowest angle over ear height hair grows at; round 0 is the forehead. */
	line: (round: number) => number;
	/** Metres long on top and at the sides. */
	top: number;
	sides: number;
	comb: 'parted' | 'aside' | 'back' | 'ahead' | 'knot';
	/** Where the parting is: -1 left, 1 right. */
	part: number;
	/** Metres it stands off the scalp everywhere, and more on top. */
	off: number;
	lift: number;
	/** 0 straight to 1 curly. */
	curl: number;
	/** How low long hair ends. */
	to?: number;
	/** How far up the sides and the nape it is cut down to the skin, 0 to 1. */
	fade?: number;
	/** Where it is tied at the back; with a knot of that radius, or a tail. */
	tie?: { y: number; z: number; knot?: number };
};

/** Forehead, temple, over the ear, nape; before the ear it grows down to a sideburn. */
const line =
	(front: number, temple: number, ear: number, nape: number) =>
	(round: number): number => {
		const a = Math.abs(round);
		const side = front + (temple - front) * soft(0.25, 0.85, a);
		const burn = side + (-0.27 - side) * soft(0.95, 1.2, a);
		const over = burn + (ear - burn) * soft(1.42, 1.6, a);
		return over + (nape - over) * soft(1.75, 2.3, a);
	};
// The lowest finger's breadth is thin hair, so a line lies that much lower than it looks.
const usual = line(0.47, 0.54, 0.12, -0.92);
/** A little of it lies over the forehead. */
const low = line(0.36, 0.42, 0.12, -0.92);
/** Without sideburns, in one slope from over the forehead to the ears. */
const bald = (round: number) => between(1.3, 0.13, soft(0.75, 1.62, Math.abs(round)));
/** Hair that is parted falls in an arch to both sides of the forehead. */
const arch = line(0.55, 0.16, 0.12, -0.92);
/** Drawn back into a tail or a knot it leaves a rounded forehead. */
const drawn = line(0.55, 0.22, 0.06, -0.92);
const high = line(0.72, 0.86, 0.14, -0.9);
const base = { part: -0.7, curl: 0.12, lift: 0.008, off: 0.007 };

export const STYLES: Record<string, Comb> = {
	side: { ...base, line: usual, top: 0.075, sides: 0.028, comb: 'aside', lift: 0.02, fade: 0.35 },
	crop: {
		...base,
		...{ line: line(0.45, 0.54, 0.12, -0.92), top: 0.032, sides: 0.014 },
		...{ comb: 'ahead', off: 0.005, lift: 0.012, fade: 0.55 }
	},
	swept: { ...base, line: high, top: 0.085, sides: 0.03, comb: 'back', lift: 0.018, fade: 0.3 },
	curls: {
		...base,
		line: usual,
		top: 0.06,
		sides: 0.04,
		comb: 'ahead',
		off: 0.013,
		lift: 0.02,
		curl: 1
	},
	// Hair is gone from the forehead to the crown, a wreath is left.
	wreath: {
		...base,
		line: (round) => between(bald(round), -0.9, soft(1.75, 2.3, Math.abs(round))),
		top: 0.03,
		sides: 0.022,
		comb: 'back',
		off: 0.0045,
		lift: 0,
		fade: 0.4
	},
	grown: {
		...base,
		line: usual,
		top: 0.1,
		sides: 0.06,
		comb: 'aside',
		part: 0.6,
		off: 0.01,
		lift: 0.014,
		curl: 0.35
	},
	centre: {
		...base,
		to: 1.4,
		line: arch,
		top: 0.34,
		sides: 0.26,
		comb: 'parted',
		part: 0,
		off: 0.01
	},
	falls: {
		...base,
		to: 1.35,
		line: arch,
		top: 0.4,
		sides: 0.3,
		comb: 'parted',
		part: -0.8,
		off: 0.013,
		lift: 0.012,
		curl: 0.3
	},
	waves: {
		...base,
		to: 1.4,
		line: arch,
		top: 0.32,
		sides: 0.24,
		comb: 'parted',
		part: 0.7,
		off: 0.018,
		lift: 0.014,
		curl: 0.95
	},
	bob: {
		...base,
		to: 1.53,
		line: arch,
		top: 0.21,
		sides: 0.13,
		comb: 'parted',
		part: -0.6,
		off: 0.014,
		lift: 0.012
	},
	short: {
		...base,
		line: usual,
		top: 0.09,
		sides: 0.055,
		comb: 'aside',
		part: 0.7,
		off: 0.012,
		lift: 0.018,
		curl: 0.4
	},
	fringe: {
		...base,
		to: 1.5,
		line: usual,
		top: 0.13,
		sides: 0.17,
		comb: 'ahead',
		part: 0,
		off: 0.012,
		lift: 0.006,
		curl: 0.1
	},
	tail: {
		...base,
		line: drawn,
		top: 0.26,
		sides: 0.1,
		comb: 'knot',
		off: 0.005,
		lift: 0.004,
		tie: { y: 1.7, z: 0.112 }
	},
	knot: {
		...base,
		line: drawn,
		top: 0.1,
		sides: 0.1,
		comb: 'knot',
		off: 0.005,
		lift: 0.004,
		tie: { y: 1.735, z: 0.1, knot: 0.036 }
	},
	nape: {
		...base,
		line: drawn,
		top: 0.1,
		sides: 0.1,
		comb: 'knot',
		off: 0.006,
		lift: 0.006,
		tie: { y: 1.625, z: 0.108, knot: 0.032 }
	},
	// Shorn at the sides, a hand's breadth of short hair on top.
	fade: {
		...base,
		...{ line: line(0.47, 0.56, 0.12, -0.8), top: 0.04, sides: 0.006 },
		...{ comb: 'ahead', off: 0.0025, lift: 0.017, fade: 1 }
	},
	messy: {
		...base,
		...{ line: low, top: 0.07, sides: 0.03, comb: 'ahead', part: 0.6 },
		...{ off: 0.009, lift: 0.021, curl: 0.55, fade: 0.25 }
	},
	tight: {
		...base,
		...{ line: usual, top: 0.03, sides: 0.02, comb: 'ahead' },
		...{ off: 0.006, lift: 0.012, curl: 1, fade: 0.6 }
	},
	pixie: {
		...base,
		...{ line: low, top: 0.09, sides: 0.04, comb: 'aside', part: 0.7 },
		...{ off: 0.01, lift: 0.018, curl: 0.2 }
	},
	undercap: {
		...base,
		line: usual,
		top: 0.03,
		sides: 0.03,
		comb: 'ahead',
		off: 0.007,
		lift: 0,
		fade: 0.3
	},
	underhat: {
		...base,
		to: 1.43,
		line: usual,
		top: 0.2,
		sides: 0.2,
		comb: 'parted',
		part: 0,
		off: 0.009,
		lift: 0
	}
};

const KINDS = {
	short: [
		...['side', 'crop', 'swept', 'curls', 'grown', 'wreath', 'short'],
		...['fade', 'messy', 'tight', 'pixie']
	],
	long: ['centre', 'falls', 'waves', 'bob'],
	bun: ['tail', 'knot', 'nape'],
	fringe: ['fringe']
} as const;
export const stylesOf = (kind: keyof typeof KINDS): readonly string[] => KINDS[kind];
/** Numbers of the short styles men, old men and women with short hair choose from. */
export const SHORT_OF = {
	man: [0, 1, 2, 3, 4, 7, 7, 8, 8, 1],
	oldMan: [0, 1, 5, 5, 7],
	woman: [6, 10],
	child: [0, 4, 8]
} as const;
