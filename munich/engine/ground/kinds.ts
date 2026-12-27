// What the ground is made of, finer than the map's ten surfaces. The bake cuts the ground into
// these kinds, the engine paves them. Of two that overlap, the one higher in its list wins.
import type { Surface } from '../../city/layers';

/** How far a carriageway lies below the pavement, in metres. Whatever drives, drives down there. */
export const KERB = 0.1;
/** What is left of the kerb where a street is crossed. */
export const LOWERED = 0.02;
/** Centre to centre is a little more than the 1435 mm between the rails' inner edges. */
export const GAUGE = 1.435;
export const RAIL_HEAD = 0.056;
export const GROOVE = 0.036;
export const KERB_STONE = 0.16;
export const GUTTER = 0.3;

type Look = {
	name: string;
	/** The map's surface it belongs to. */
	surface: Surface;
	colour: number;
	rough: number;
	/** Which picture of the texture array, how many metres one repeat spans, how deep it looks. */
	layer: number;
	tile: number;
	bump: number;
	/** Metres below (-) or above the pavement. */
	level: number;
};
/** The pictures of the texture array, in order. */
export const LAYERS = [
	'asphalt',
	'setts',
	'granite',
	'gravel',
	'grass',
	'litter',
	'blocks',
	'wear'
] as const;
type Layer = (typeof LAYERS)[number];

const kind = <N extends string>(
	name: N,
	surface: Surface,
	colour: number,
	rough: number,
	picture: Layer,
	tile: number,
	bump: number,
	level = 0
) => ({ name, surface, colour, rough, layer: LAYERS.indexOf(picture), tile, bump, level });

/** Carriageways and tracks. The last one takes what the others leave. */
export const LOWER = [
	kind('steel', 'tram', 0xb9bcc0, 0.28, 'granite', 1, 0.05, -KERB),
	kind('groove', 'tram', 0x1d1b19, 0.9, 'granite', 1, 0.05, -KERB),
	kind('trackpad', 'tram', 0x77736c, 0.85, 'granite', 2, 0.4, -KERB),
	kind('gutter', 'asphalt', 0x85827c, 0.8, 'blocks', 2.4, 0.9, -KERB),
	kind('paint', 'asphalt', 0xd9d8d2, 0.62, 'asphalt', 3, 0.45, -KERB),
	kind('redlane', 'asphalt', 0x8d3f33, 0.85, 'asphalt', 3, 0.6, -KERB),
	kind('trambed', 'tram', 0x6d6b67, 0.86, 'asphalt', 3, 0.7, -KERB),
	kind('tramgrass', 'tram', 0x5b6b3a, 1, 'grass', 2.4, 1, -KERB),
	kind('lane', 'asphalt', 0x78746d, 0.78, 'setts', 3, 1, -KERB),
	kind('road', 'asphalt', 0x676664, 0.88, 'asphalt', 3, 0.8, -KERB)
] as const;

/** Everything at the height people walk at, and water. */
export const UPPER = [
	kind('steelflush', 'tram', 0xb9bcc0, 0.28, 'granite', 1, 0.05),
	kind('grooveflush', 'tram', 0x1d1b19, 0.9, 'granite', 1, 0.05),
	kind('kerb', 'pavement', 0xb2aea5, 0.72, 'granite', 1.4, 0.5),
	kind('tactile', 'pavement', 0xbab7ae, 0.8, 'granite', 1.4, 0.3),
	kind('platform', 'pavement', 0x9a968e, 0.85, 'granite', 2, 0.4),
	kind('symbol', 'cycle', 0xd9d8d2, 0.62, 'asphalt', 3, 0.45),
	kind('basin', 'water', 0x7d8a86, 0.06, 'granite', 2, 0, -0.05),
	kind('pool', 'water', 0x5f7d78, 0.06, 'granite', 2, 0, 0.3),
	kind('rim', 'water', 0xa8a297, 0.7, 'granite', 1.4, 0.4, 0.42),
	kind('rail', 'rail', 0x6b6156, 1, 'gravel', 1.6, 1),
	kind('cycle', 'cycle', 0x84564c, 0.88, 'asphalt', 3, 0.6),
	kind('gravel', 'path', 0x898070, 0.95, 'gravel', 2, 0.8),
	kind('trail', 'path', 0x77746f, 0.9, 'asphalt', 3, 0.8),
	kind('setts', 'plaza', 0x928d84, 0.78, 'setts', 3, 1),
	kind('plates', 'plaza', 0xaaa59b, 0.82, 'granite', 2, 0.4),
	kind('slabs', 'plaza', 0xaca69b, 0.74, 'granite', 2, 0.5),
	kind('yard', 'asphalt', 0x6a6966, 0.9, 'asphalt', 3, 0.8),
	kind('walk', 'path', 0x9b978f, 0.86, 'granite', 2, 0.4),
	kind('foam', 'water', 0x55695a, 0.6, 'granite', 1, 0, -0.9),
	kind('river', 'water', 0x44563f, 0.08, 'granite', 1, 0, -0.9),
	kind('pond', 'water', 0x36452f, 0.05, 'granite', 1, 0, -0.35),
	kind('sand', 'path', 0xc4b48f, 0.98, 'gravel', 1.2, 0.35),
	kind('grass', 'grass', 0x5b6b3a, 1, 'grass', 2.4, 1),
	kind('wood', 'wood', 0x5a5636, 1, 'litter', 2.2, 1),
	kind('bank', 'pavement', 0x7d776a, 0.9, 'blocks', 2.4, 0.8),
	kind('pavement', 'pavement', 0x9b978f, 0.86, 'granite', 2, 0.4)
] as const;

export const KINDS: readonly Look[] = [...LOWER, ...UPPER];
export type Kind = (typeof LOWER)[number]['name'] | (typeof UPPER)[number]['name'];
export const kindOf = (name: Kind): number => KINDS.findIndex((k) => k.name === name);

/** The field map covers the centre: texels a side, metres a texel, and the steps its four channels
 * are rounded to, which packs them to a third of the size. */
export const FIELD = { size: 1536, step: 1.25, steps: [2, 16, 8, 16] } as const;
/** Lanes are told in steps of a lane's width: 128 is a street's middle, 30 steps are one lane. */
export const LANE_STEPS = 30;
/** Distances to a kerb and to a wall are told up to this many metres. */
export const NEAR_EDGE = 4;
