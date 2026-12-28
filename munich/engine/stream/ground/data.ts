// The file of one tile of ground, read back. A cell of the map is never cut: it lies in the tile of
// its middle and hangs over its edge, so that every triangle is the one the whole map has. A corner
// knows its height and which way the land leans there, because a worker has no map of heights.
//
// The pavement of the centre exists twice, as in the whole map: with kerbs in quarters of a tile
// (17 digits), without them in whole tiles (16 digits). Outside the centre there is only the second.
import type { Box } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import type { TileId } from '../../../city/tile';
import { unwound } from '../wire';

/** Digits of a whole tile's name, and of a quarter's. */
export const [WHOLE, QUARTER] = [16, 17];
/** Metres of the smallest cell; larger ones are twice or four times as long. */
export const CELL = 32;
/** A cell's column, row and size in one number. */
export const codeOf = (column: number, row: number, size: number): number =>
	column | (row << 5) | (Math.log2(size / CELL) << 10);
export const cellOf = (code: number): readonly [column: number, row: number, size: number] => [
	code & 31,
	(code >> 5) & 31,
	CELL << (code >> 10)
];

export type GroundMeta = {
	/** West, lowest and north corner of all numbers, and how high the highest lies over it. */
	from: readonly [x: number, y: number, z: number];
	tall: number;
	box: Box;
	/** Its quarters, and how many pieces and cells of upright faces of the lists belong to each. */
	quarters: { id: TileId; pieces: number; steps: number }[];
	/** The field of the centre that lies in this quarter: first column and row, and how many. */
	field?: readonly [column: number, row: number, wide: number, high: number];
};

/** Numbers per piece: cell, corners, triangles, and what it is paved with: the kind, 256 times the
 * map's surface, and AGAIN if the plain ground has it too. */
export const PIECE = 4;
export const AGAIN = 1 << 15;
/** Numbers per piece that is drawn finer than the map has it: which one, corners, triangles. */
export const FLAT = 3;

export type GroundTile = {
	meta: GroundMeta;
	piece: Uint16Array;
	/** Along the cell, 65535 at its end; millimetres over the lowest; hundredths of a metre from 128. */
	xz: Uint16Array;
	y: Uint16Array;
	lift: Uint8Array;
	/** East and south part of the way the land looks, 128 for none. */
	lean: Uint8Array;
	/** By triangle. */
	turn: Uint8Array;
	index: Uint16Array;
	/** The map's own triangles where those above were divided to follow the land. */
	flat: Uint16Array;
	flatIndex: Uint16Array;
	/** Upright faces: cell and how many (or AGAIN); two ends; low, highA, highB and kind; the land at both. */
	stepCell: Uint16Array;
	stepXZ: Uint16Array;
	stepLift: Uint8Array;
	stepY: Uint16Array;
	/** Lane, kerb and wall, one after the other. */
	field?: Uint8Array;
	/** Lawns (stream/green/data.ts): how far they lie off the land, and where they are. */
	gapAt?: Uint16Array;
	gap?: Int16Array;
	lawnAt?: Uint16Array;
	lawn?: Uint8Array;
};

/** Lists that lie in the file as steps from one number to the next, and how far apart those are. */
export const WOUND = {
	...{ xz: 2, y: 1, index: 1, flatIndex: 1, stepXZ: 4, stepY: 2 }
} as const;

export function readGround({ arrays, meta }: { arrays: Arrays; meta: GroundMeta }): GroundTile {
	const short = (name: keyof typeof WOUND) =>
		unwound(arrays[name] as Uint8Array, Uint16Array, WOUND[name]);
	return {
		...(arrays as unknown as GroundTile),
		...{ meta, xz: short('xz'), y: short('y'), index: short('index') },
		...{ flatIndex: short('flatIndex'), stepXZ: short('stepXZ'), stepY: short('stepY') }
	};
}
