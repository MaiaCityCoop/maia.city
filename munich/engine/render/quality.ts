// What each quality level spends. Every number falls from high to low, so a slower card always gets
// a cheaper picture; the street and the light stay the same, only their edges get coarser.
import type { Quality } from '../part';

export type Level = {
	/** Edge smoothing inside the drawing itself. */
	samples: number;
	/** Pixels along one side of one of the four shadow maps. */
	tile: number;
	/** How many of the four are drawn, from the nearest on; what lies further has no shadow. */
	maps: number;
	/** Look-ups per pixel: for what blocks the sun, and for the shadow's edge. */
	search: number;
	taps: number;
	/** Directions and steps of the ambient occlusion seen by the camera; 0 leaves only the sky's. */
	slices: number;
	reaches: number;
	/** Steps of a reflected ray; 0 leaves wet streets to the sky's own reflection. */
	mirror: number;
	/** Halvings of the picture the glow is made from. */
	glow: number;
};

export const LEVELS: Record<Quality, Level> = {
	high: {
		samples: 4,
		tile: 2048,
		maps: 4,
		search: 8,
		taps: 14,
		slices: 2,
		reaches: 4,
		mirror: 26,
		glow: 6
	},
	medium: {
		samples: 4,
		tile: 1536,
		maps: 4,
		search: 6,
		taps: 8,
		slices: 1,
		reaches: 4,
		mirror: 14,
		glow: 5
	},
	low: {
		samples: 2,
		tile: 1024,
		maps: 3,
		search: 0,
		taps: 5,
		slices: 0,
		reaches: 0,
		mirror: 0,
		glow: 4
	}
};
