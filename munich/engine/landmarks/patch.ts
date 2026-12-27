// Where on the map a famous building stands: the ground its model fills instead of plain bodies.
import type { V2 } from './kit/clay';

/** A patch of the city a model fills, and which bodies in it stay as they are. */
export type Patch = {
	name: string;
	/** Corners in metres from Marienplatz; every body whose middle lies inside belongs to it. */
	ring: V2[];
	/** Square metres a body must have at least, or at most, to be meant. */
	least?: number;
	most?: number;
};

export const square = (x: number, z: number, r: number): V2[] => [
	[x - r, z - r],
	[x + r, z - r],
	[x + r, z + r],
	[x - r, z + r]
];
