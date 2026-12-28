// The pictures of leaves by name, in the order in which they lie on the sheet (sheet.ts draws them).
export const LAYERS = [
	'beech',
	'hornbeam',
	'maple',
	'ash',
	'mass',
	'thick',
	'twigs',
	'yew',
	'ivy',
	'nettle',
	'grass',
	'wire',
	'litter'
] as const;
export type Layer = (typeof LAYERS)[number];
export const layerOf = (layer: Layer): number => LAYERS.indexOf(layer);
