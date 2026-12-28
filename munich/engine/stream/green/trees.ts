// The file of all trees and shrubs of the city (bake/tiles/green/trees.ts), read back into lists.
import type { Box } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import type { TileId } from '../../../city/tile';
import { unwound } from '../wire';

export type TreesMeta = {
	/** In the order of the list: its tiles, and how many trees each has. */
	tiles: { id: TileId; many: number }[];
	/** The parts of the city that plant a place themselves, by the bit they have in `whose`. */
	takers: string[];
};
export type TreesFile = { meta: TreesMeta; arrays: Arrays };
/** Twelve bytes a tree. */
export type Trees = {
	meta: TreesMeta;
	/** Centimetres east and south of the tile's corner, and over the city's own zero. */
	x: Uint16Array;
	z: Uint16Array;
	y: Int16Array;
	/** Centimetres too. */
	tall: Uint16Array;
	wide: Uint16Array;
	/** Number of the species, and BEHIND for a tree behind the houses, whose trunk is thinner. */
	kind: Uint8Array;
	/** The lower bits name the parts a tree gives way to, the upper ones those that bring it. */
	whose: Uint8Array;
};
export const BRINGS = 4;
export const BEHIND = 64;

/** A tile falls apart into so many squares of so many centimetres, to find what grows near the eye.
 * The trees lie in the order of these squares. */
export const [ACROSS, DOWN] = [8, 12];
export const SIDE = 5120;
/** The square of a tree, from its centimetres in the tile. */
export const cellOf = (x: number, z: number): number =>
	Math.min(Math.floor(z / SIDE), DOWN - 1) * ACROSS + Math.min(Math.floor(x / SIDE), ACROSS - 1);
/** The corner of a tile in whole centimetres; what stands in it is counted from there. */
export const cornerOf = ({ minX, minZ }: Box): readonly [x: number, z: number] => [
	Math.floor(minX * 100),
	Math.floor(minZ * 100)
];

export function readTrees({ meta, arrays }: TreesFile): Trees {
	const list = (name: string) => unwound(arrays[name] as Uint8Array, Uint16Array);
	return {
		...{ meta, x: list('x'), z: list('z'), y: new Int16Array(list('y').buffer as ArrayBuffer) },
		...{ tall: list('tall'), wide: list('wide') },
		...{ kind: arrays.kind as Uint8Array, whose: arrays.whose as Uint8Array }
	};
}
