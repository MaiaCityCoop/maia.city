// The ground's surfaces, in the order they win where two overlap: first in the list wins.
export const SURFACES = [
	'tram',
	'asphalt',
	'rail',
	'cycle',
	'path',
	'plaza',
	'water',
	'grass',
	'wood',
	'pavement'
] as const;
export type Surface = (typeof SURFACES)[number];

/** Point objects along the streets, by the number the bake stores. */
export const PROPS = [
	'tree',
	'lamp',
	'bench',
	'bin',
	'signal',
	'bollard',
	'hydrant',
	'postbox',
	'fountain',
	'bikerack',
	'stop',
	'artwork',
	'info',
	'manhole'
] as const;
export type Prop = (typeof PROPS)[number];
