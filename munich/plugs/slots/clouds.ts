// Where there is cloud, and how thick: one GLSL function, which the clouds and their shadow on the
// ground both march through. It is kept as lines of text. It can reach nothing beyond the card, but
// it can be slow or ugly, so a person looks at it first.
import { FIELD_GLSL } from '../../engine/sky/cloudfield';
import { cut, glslWrong, put } from '../shader';
import type { Slot } from '../slot';

export const FIELD = 'float cloudAt(vec3 p, float lod, bool curls, float part)';

export const clouds: Slot<string[]> = {
	name: 'weather.clouds',
	version: 1,
	says: 'In: a place in metres, how coarse to look, whether curls count, and the share of a cloud. Out: 0 for clear air to 1 for the densest cloud. It may read uCloudMap, uCloudBlock, uSlab, uStuff and uDrift. Take uDrift off the place and repeat every 12,000 m, for the shadow on the ground does both. It runs about 100 times for every pixel of the sky.',
	own: { field: cut(FIELD_GLSL, FIELD).split('\n') },
	limits: { list: 'line', least: 1, most: 200 },
	wrong: (lines) => glslWrong(lines.join('\n'), FIELD)
};

/** A shader of the sky with another field of clouds in it. */
export const withField = (shader: string, field: string[]): string =>
	put(shader, FIELD, field.join('\n'));
