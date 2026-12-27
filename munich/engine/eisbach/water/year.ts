// What the year does to the water: from May on the mountains' meltwater makes it milky green, in
// autumn and winter it is clear and nearly black; and the crowns over it are full or bare.
import type { Season } from '../../../film/types';
import type { Air } from '../../part';

type Three = [number, number, number];
export type Year = {
	/** Shares of the light that come back: from deep water, from water full of air, from the bed. */
	body: Three;
	milk: Three;
	bed: Three;
	/** How much light a metre swallows. */
	murk: number;
	/** The wood, against a white sheet on open ground. */
	wood: Three;
	/** Half the width of the strip of sky, share of holes in the crowns, share of leaves. */
	crowns: Three;
	/** Share of the sky's light that gets down to the stream. */
	reaches: number;
	/** How much brighter the open sky is than the light down here lets one expect. */
	glare: number;
	/** How far the break reaches up the ramp in the east, how strong broken water crosses the tongue,
	 * and the lace on the face: high water as in the picture of May 2014, low as in November 2022. */
	stand: Three;
};

const YEAR: Record<Season, Year> = {
	spring: {
		...{ body: [0.13, 0.175, 0.08], milk: [0.3, 0.345, 0.26], bed: [0.085, 0.075, 0.035] },
		...{ murk: 1.3, wood: [0.06, 0.085, 0.022], crowns: [3.6, 0.24, 0.7] as Three },
		...{ reaches: 0.55, glare: 3.4, stand: [0.8, 0.5, 0.03] as Three }
	},
	summer: {
		...{ body: [0.205, 0.265, 0.13], milk: [0.32, 0.355, 0.295], bed: [0.09, 0.08, 0.036] },
		...{ murk: 1.6, wood: [0.045, 0.072, 0.018], crowns: [3, 0.14, 1] as Three },
		...{ reaches: 0.58, glare: 7, stand: [1, 0.04, 0] as Three }
	},
	autumn: {
		...{ body: [0.034, 0.041, 0.031], milk: [0.265, 0.315, 0.2], bed: [0.075, 0.062, 0.03] },
		...{ murk: 1.1, wood: [0.1, 0.08, 0.05], crowns: [3.8, 0.3, 0.45] as Three },
		...{ reaches: 0.62, glare: 3, stand: [0, 1.45, 0.13] as Three }
	},
	winter: {
		...{ body: [0.022, 0.0265, 0.02], milk: [0.28, 0.32, 0.26], bed: [0.07, 0.062, 0.036] },
		...{ murk: 1, wood: [0.085, 0.08, 0.07], crowns: [4.5, 0.42, 0.1] as Three },
		...{ reaches: 0.72, glare: 1.9, stand: [0.3, 1.3, 0.12] as Three }
	}
};

export const yearOf = ({ season }: Pick<Air, 'season'>): Year => YEAR[season];
