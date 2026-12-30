// The shape of a film's picture: wide as a screen, or upright as a phone.
import type { Size } from './pace';

export type Shape = '16:9' | '9:16';
/** A size given for a wide picture, for one of this shape. */
export const inShape = ([wide, high]: Size, shape: Shape = '16:9'): Size =>
	shape === '9:16' ? [high, wide] : [wide, high];
