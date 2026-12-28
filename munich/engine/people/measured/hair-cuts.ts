// The cuts people in Munich wear on the measured skull: how long hair is at every place, which way
// it is combed, how far it stands off and where it ends. hair-grow.ts grows them.
import { MORE } from './hair-more';

export type Flow = 'ahead' | 'back' | 'aside' | 'parted' | 'tied';

export type Cut = {
	flow: Flow;
	/** Metres to the right at which hair is parted. */
	part?: number;
	/** Metres long: on top, at the sides, at the nape. */
	top: number;
	side: number;
	nape: number;
	/** Metres the outermost hair stands off the scalp, on top and at the sides. */
	high: number;
	beside: number;
	/** The height at which long hair is cut. */
	to?: number;
	/** Tufts before the eye, and how broad most of them are, in metres. */
	tufts: number;
	wide: number;
	/** Corners along a tuft. */
	steps: number;
	/** How far a curl swings out, in metres, and how long one is. */
	curl?: number;
	wave?: number;
	/** Its painted locks are wavy ones; every tuft is a curl of its own, wound up. */
	waves?: boolean;
	rings?: boolean;
	/** How much every tuft goes its own way, 0 to 1. */
	wild: number;
	/** How much short hair rises from the scalp instead of lying on it. */
	rise?: number;
	/** Metres the front hair falls over the forehead. */
	fringe?: number;
	/** Long hair goes behind the ears. */
	tucked?: boolean;
	/** Where it is tied: with a tail as long as that, or a knot of that radius. */
	tie?: { y: number; z: number; tail?: number; knot?: number };
};

const man = { wild: 0.35, steps: 3, nape: 0.012, tufts: 290, wide: 0.021 } as const;
const long = { flow: 'parted', wild: 0.16, steps: 10, tufts: 66, wide: 0.037 } as const;
const tied = { flow: 'tied', wild: 0.12, steps: 6, tufts: 100, wide: 0.028 } as const;

export const CUTS: Record<string, Cut> = {
	side: {
		...{ ...man, flow: 'aside', part: -0.032, top: 0.075, side: 0.022 },
		...{ high: 0.021, beside: 0.008, rise: 0.5, wild: 0.25, steps: 4, tufts: 210, wide: 0.024 }
	},
	crop: { ...man, flow: 'ahead', top: 0.026, side: 0.014, high: 0.014, beside: 0.006, rise: 0.6 },
	swept: {
		...{ ...man, flow: 'back', top: 0.09, side: 0.045, nape: 0.05, high: 0.027, beside: 0.012 },
		...{ rise: 0.8, wild: 0.24, steps: 4, tufts: 200, wide: 0.026 }
	},
	curls: {
		...{ ...man, flow: 'ahead', top: 0.062, side: 0.045, nape: 0.036, high: 0.034, beside: 0.018 },
		...{ rings: true, steps: 2, tufts: 430, wide: 0.032 }
	},
	grown: {
		...{ ...man, flow: 'aside', part: 0.026, top: 0.11, side: 0.07, nape: 0.05 },
		...{ high: 0.021, beside: 0.015, rise: 0.6, curl: 0.003, wave: 0.07, wild: 0.4 },
		...{ steps: 4, tufts: 200, wide: 0.026 }
	},
	wreath: {
		...{ ...man, flow: 'back', top: 0.012, side: 0.02, high: 0.004, beside: 0.007 },
		...{ rise: 0.2 }
	},
	fade: {
		...{ ...man, flow: 'ahead', top: 0.042, side: 0.007, nape: 0.005, high: 0.026, beside: 0.0035 },
		...{ rise: 0.75, wild: 0.45 }
	},
	messy: {
		...{ ...man, flow: 'ahead', top: 0.06, side: 0.02, high: 0.026, beside: 0.008, rise: 0.6 },
		...{ fringe: 0.03, wild: 0.6, steps: 4, tufts: 220, wide: 0.022, curl: 0.002, wave: 0.05 }
	},
	tight: {
		...{ ...man, flow: 'ahead', top: 0.044, side: 0.032, nape: 0.024, high: 0.02, beside: 0.01 },
		...{ rings: true, steps: 2, tufts: 430, wide: 0.026 }
	},
	short: {
		...{ ...man, flow: 'aside', part: 0.03, top: 0.095, side: 0.06, nape: 0.04 },
		...{ high: 0.023, beside: 0.015, rise: 0.6, wild: 0.35, steps: 4, tufts: 200, wide: 0.026 }
	},
	pixie: {
		...{ ...man, flow: 'aside', part: 0.034, top: 0.085, side: 0.045, nape: 0.03 },
		...{ high: 0.021, beside: 0.012, fringe: 0.045, rise: 0.5, wild: 0.35 },
		...{ steps: 4, tufts: 210, wide: 0.024 }
	},
	// Long hair: to the shoulders, loose, in waves, to the jaw, behind the ears.
	centre: {
		...long,
		part: 0,
		top: 0.4,
		side: 0.4,
		nape: 0.4,
		to: 1.455,
		high: 0.019,
		beside: 0.013
	},
	falls: {
		...{ ...long, part: 0.028, top: 0.5, side: 0.5, nape: 0.5, to: 1.36, high: 0.023 },
		...{ beside: 0.02, curl: 0.004, wave: 0.16 }
	},
	waves: {
		...{ ...long, part: -0.022, top: 0.5, side: 0.5, nape: 0.5, to: 1.39, high: 0.024 },
		...{
			beside: 0.022,
			curl: 0.007,
			wave: 0.14,
			waves: true,
			wild: 0.2,
			steps: 12,
			tufts: 60,
			wide: 0.038
		}
	},
	bob: {
		...long,
		part: 0.024,
		top: 0.3,
		side: 0.3,
		nape: 0.2,
		to: 1.545,
		high: 0.022,
		beside: 0.016
	},
	behind: {
		...{ ...long, part: 0.01, top: 0.45, side: 0.45, nape: 0.45, to: 1.39, high: 0.018 },
		...{ beside: 0.012, tucked: true }
	},
	fringe: {
		...{ ...long, part: 0, top: 0.4, side: 0.4, nape: 0.4, to: 1.45, high: 0.02, beside: 0.014 },
		fringe: 0.062
	},
	tail: {
		...tied,
		top: 0.2,
		side: 0.2,
		nape: 0.12,
		high: 0.008,
		beside: 0.006,
		tie: { y: 1.7, z: 0.118, tail: 0.27 }
	},
	knot: {
		...tied,
		top: 0.2,
		side: 0.2,
		nape: 0.16,
		high: 0.011,
		beside: 0.008,
		wild: 0.25,
		tie: { y: 1.742, z: 0.098, knot: 0.036 }
	},
	nape: {
		...tied,
		top: 0.2,
		side: 0.2,
		nape: 0.1,
		high: 0.012,
		beside: 0.009,
		wild: 0.25,
		tie: { y: 1.635, z: 0.112, knot: 0.032 }
	},
	undercap: {
		...man,
		flow: 'ahead',
		top: 0.012,
		side: 0.02,
		high: 0.002,
		beside: 0.005,
		rise: 0.1
	},
	underhat: {
		...long,
		part: 0,
		top: 0.4,
		side: 0.4,
		nape: 0.4,
		to: 1.45,
		high: 0.004,
		beside: 0.008,
		tufts: 74
	},
	...MORE
};
