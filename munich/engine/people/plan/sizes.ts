// How much room everything along the streets takes that lets nobody through. The register of what
// is solid (solid/street.ts) and the ways of people (bodies.ts) read this one table, so whoever
// walks by themselves keeps clear of exactly what stops a visitor.
import type { ThingKind } from '../catalog';

/** A post by its radius and height; a box by half its breadth, half its depth, its height and how
 * far its middle lies behind the thing's own; null what stops nobody. Metres, from the models. */
type Size = readonly [r: number, tall: number] | readonly [number, number, number, number] | null;
export const SIZE: Record<ThingKind, Size> = {
	mast: [0.11, 8],
	candelabra: [0.14, 4],
	cluster: [0.11, 4],
	hung: null,
	wire: null,
	bench: [0.9, 0.29, 0.9, 0.05],
	bin: [0.21, 1.04],
	bollard: [0.06, 0.92],
	hydrant: [0.13, 1.05],
	lid: null,
	postbox: [0.25, 0.18, 1.45, 0],
	info: [0.41, 0.06, 2.24, 0],
	column: [0.7, 3.6],
	signU: [0.05, 3.2],
	signS: [0.05, 3.2],
	signH: [0.05, 2.7],
	shelter: [2.05, 0.1, 2.4, 0.72],
	signal: [0.07, 3.4],
	signalArm: [0.1, 6],
	bike: [0.2, 0.84, 1.02, 0],
	hoop: [0.03, 0.4, 0.85, 0],
	table: [0.35, 0.74],
	chair: [0.22, 0.23, 0.86, 0],
	parasol: [0.03, 2],
	beerset: [1.1, 0.73, 0.78, 0],
	counter: [1.1, 0.52, 1.05, -0.63],
	tub: [0.36, 1.2],
	stair: null,
	cat: null
};

/** A lime of 20 m has a trunk of about 60 cm. */
export const trunkOf = (tall: number): number => 0.06 + tall * 0.012;
/** The trunk of a tree behind the houses. */
export const YARD_TRUNK = 0.18;
/** Metres up to which a clipped hedge is stepped over. */
export const KNEE = 0.45;
