// Ways to cut and comb hair. A style says how low hair grows at every side of the head, how long
// it is on top and at the sides, which way it is combed and how it stands off.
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
	/** Shares of the usual number and width of locks. */
	many?: number;
	wide?: number;
	/** Where it is tied at the back; with a knot of that radius, or a tail. */
	tie?: { y: number; z: number; knot?: number };
};

/** Forehead, temple, over the ear, nape. */
const line =
	(front: number, temple: number, ear: number, nape: number) =>
	(round: number): number => {
		const a = Math.abs(round);
		const side = front + (temple - front) * soft(0.25, 0.85, a);
		const over = side + (ear - side) * soft(1.0, 1.4, a);
		return over + (nape - over) * soft(1.75, 2.3, a);
	};
const usual = line(0.62, 0.5, 0.12, -0.92);
const high = line(0.72, 0.86, 0.14, -0.9);
const base = { part: -0.7, curl: 0.12, lift: 0.008, off: 0.007 };

export const STYLES: Record<string, Comb> = {
	side: { ...base, line: usual, top: 0.075, sides: 0.028, comb: 'aside', lift: 0.014 },
	crop: { ...base, line: usual, top: 0.022, sides: 0.012, comb: 'ahead', off: 0.004, lift: 0.004 },
	swept: { ...base, line: high, top: 0.085, sides: 0.03, comb: 'back', lift: 0.018 },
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
		line: line(1.32, 1.05, 0.14, -0.9),
		top: 0.03,
		sides: 0.022,
		comb: 'back',
		off: 0.006,
		lift: 0,
		many: 0.7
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
		line: usual,
		top: 0.34,
		sides: 0.26,
		comb: 'parted',
		part: 0,
		off: 0.01
	},
	falls: {
		...base,
		to: 1.35,
		line: usual,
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
		line: usual,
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
		line: usual,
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
		line: usual,
		top: 0.26,
		sides: 0.1,
		comb: 'knot',
		off: 0.005,
		lift: 0.004,
		tie: { y: 1.7, z: 0.112 }
	},
	knot: {
		...base,
		line: usual,
		top: 0.1,
		sides: 0.1,
		comb: 'knot',
		off: 0.005,
		lift: 0.004,
		tie: { y: 1.735, z: 0.1, knot: 0.036 }
	},
	nape: {
		...base,
		line: usual,
		top: 0.1,
		sides: 0.1,
		comb: 'knot',
		off: 0.006,
		lift: 0.006,
		tie: { y: 1.625, z: 0.108, knot: 0.032 }
	},
	undercap: {
		...base,
		line: usual,
		top: 0.03,
		sides: 0.03,
		comb: 'ahead',
		off: 0.004,
		lift: 0,
		many: 0.6
	},
	underhat: {
		...base,
		line: usual,
		top: 0.2,
		sides: 0.2,
		comb: 'parted',
		part: 0,
		off: 0.006,
		lift: 0,
		many: 0.7
	}
};

const KINDS = {
	short: ['side', 'crop', 'swept', 'curls', 'grown', 'wreath', 'short'],
	long: ['centre', 'falls', 'waves', 'bob'],
	bun: ['tail', 'knot', 'nape'],
	fringe: ['fringe']
} as const;
export const stylesOf = (kind: keyof typeof KINDS): readonly string[] => KINDS[kind];
/** Numbers of the short styles men, old men and women with short hair choose from. */
export const SHORT_OF = {
	man: [0, 1, 1, 2, 3, 4],
	oldMan: [0, 1, 5, 5],
	woman: [6],
	child: [0, 4]
} as const;
