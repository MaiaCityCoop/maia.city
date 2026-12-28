// The rivers of one tile as they lie in its file: squares of water with one cell of their neighbours
// all around, the walls along them, and what lies on the gravel. Bake and builder share these numbers.
import type { Box } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import type { LayerName } from '../../water/file';
import { unwound } from '../wire';

/** Cells along a square's side with those of its neighbours, and all of them. */
export const SIDE = 34;
export const DOTS = SIDE * SIDE;
/** Steps of a tile's numbers in one unit. Flow, roughness and stone are the very bytes of the picture
 * on the card; the water's height is told from the square's own. A bank rises up to twenty-seven
 * metres over it. */
export const STEPS = { level: 2000, bed: 1000, edge: 1000, bank: 20, swing: 20 } as const;
export type Fine = 'level' | 'bed' | 'edge';
export const FINE = ['level', 'bed', 'edge'] as const satisfies readonly LayerName[];

/** Corners of the walls are told in these steps from the middle of their tile, metres. */
export const GRAIN = 1 / 200;
/** Numbers a wall's corner has in the file: where it lies, how far along the wall it stands and how
 * high over the water, how high the wall is there, and what kind of stone it is. */
export const WORDS = 7;
/** Steps in a metre along a wall, whose outline is up to nineteen kilometres long, and of its heights. */
export const [ALONG, UP] = [200, 1000];
/** The same of a thing on the gravel: kind, place, size, its own number, and the water beside it. */
export const THING = 7;

export type WaterTileMeta = {
	box: Box;
	/** Where the walls' corners are counted from. */
	from: readonly [x: number, y: number, z: number];
	/** Triangles of the walls that are there always; the rest only where the water of the Eisbach wave
	 * is not drawn by the wave itself. */
	always: number;
};
export type WaterTile = {
	meta: WaterTileMeta;
	/** Where in the frame each square lies, its height, and whether a stream gnaws at its bank. */
	at: Uint16Array;
	base: Float32Array;
	gnawed: Uint8Array;
	fine: Record<Fine, Int16Array>;
	/** East, south, roughness, stone: one after the other. */
	flow: Uint8Array;
	bank: Uint8Array;
	swing: Uint8Array;
	walls: { words: Int32Array; up: Int8Array; index: Uint32Array };
	things: Float32Array;
	/** Cells of the squares, one square after the other, on which a street runs over the shore. */
	street: Uint32Array;
};

const signed = (bytes: Uint8Array, apart: number): Int16Array =>
	Int16Array.from(unwound(bytes, Int32Array, apart));

export function readWater({ arrays, meta }: { arrays: Arrays; meta: WaterTileMeta }): WaterTile {
	const of = (name: string) => arrays[name] as Uint8Array;
	return {
		meta,
		at: arrays.at as Uint16Array,
		base: arrays.base as Float32Array,
		gnawed: of('gnawed'),
		fine: {
			level: signed(of('level'), SIDE),
			bed: signed(of('bed'), SIDE),
			edge: signed(of('edge'), SIDE)
		},
		flow: of('flow'),
		bank: of('bank'),
		swing: of('swing'),
		walls: {
			words: unwound(of('wall'), Int32Array, WORDS),
			up: Int8Array.from(of('wallUp'), (v) => v - 128),
			index: unwound(of('wallIndex'), Uint32Array)
		},
		things: arrays.things as Float32Array,
		street: arrays.street as Uint32Array
	};
}

const ask = new DataView(new ArrayBuffer(4));
/** A number as the half of a float the card reads, rounded as three.js rounds it: towards nothing. */
export function toHalf(v: number): number {
	ask.setFloat32(0, v);
	const bits = ask.getUint32(0);
	const [sign, e, m] = [(bits >>> 16) & 0x8000, ((bits >>> 23) & 255) - 112, bits & 0x7fffff];
	if (e <= -11) return sign;
	if (e <= 0) return sign | ((m | 0x800000) >> (14 - e));
	return sign | (e << 10) | (m >> 13);
}
