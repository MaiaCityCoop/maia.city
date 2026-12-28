// Moulded stone (bridges, towers, statues) as it lies in a file: what Clay makes of a building
// (landmarks/kit/clay.ts), told in whole steps, and the bodies that were cut out of it
// (mould/cut.ts). Growing them takes a phone's page many frames, reading them takes a worker a few
// milliseconds. Bake and worker share these numbers; no page and no renderer in here.
import type { Pt } from '../../../city/geo';
import type { Ring } from '../../../city/outlines';
import type { Arrays } from '../../../city/pack';
import type { Block } from '../../body';
import type { Sheet } from '../contract';
import { unwound } from '../wire';

export type V3 = readonly [x: number, y: number, z: number];

/** Steps of a stone's picture from one of its repeats to the next, as a power of two: a quarter of its
 * dots, and less only on a wall so long that two bytes could not count them. */
export const PICTURE = 11;
/** Metres of a step at most, for a shape one stands before: its edges are straight to a hair. */
export const STEP = 0.001;
/** Steps in a metre of the bodies. */
export const BODY = 1000;
/** Corners a piece has at most: 24 or 28 bytes each and their triangles are about a megabyte, which
 * is what one frame sends to the card. */
export const MOST = 32_000;
/** The largest number two bytes hold. */
export const LARGE = 32767;

/** One draw call of a shape. Its corners are counted in steps of `grain` metres from `from`, the same
 * in all pieces of a shape: where two of them meet no gap may open. */
export type Piece = {
	corners: number;
	/** Numbers of its index, three a triangle. */
	words: number;
	from: V3;
	grain: number;
	/** The ball around it, in the same steps. */
	ball: [x: number, y: number, z: number, radius: number];
};
/** What is known of a building from the beginning: where it stands, how near one has to come for its
 * small parts (landmarks/detail.ts), the file they lie in, and what they weigh then. */
export type Place = {
	name: string;
	at: Pt;
	reach: number;
	near?: number;
	file: string;
	bytes: { card: number; page: number };
};
/** Bodies that were cut out of the same shape under one name. */
export type Lot = { name: string; many: number };

/** The far shapes of all buildings in one file: so many pieces for each. */
export type FarMeta = { pieces: Piece[]; places: Place[]; each: number[] };
export type NearMeta = { pieces: Piece[]; lots: Lot[] };

/** Three or four planes of bytes, one after the other, as the four bytes a corner has on the card. */
function woven<T extends Uint8Array | Int8Array>(planes: T, out: T, from: number, all: number): T {
	const many = out.length / 4;
	for (let k = 0; k * all < planes.length; k++)
		for (let i = 0; i < many; i++) out[i * 4 + k] = planes[k * all + from + i]!;
	return out;
}

/** The pieces of a file as sheets: 24 bytes a corner, and four more for a shape so long that its steps
 * need more than two bytes. */
export function sheetsOf(arrays: Arrays, pieces: readonly Piece[]): Sheet[] {
	const of = (name: string) => arrays[name] as Uint8Array;
	const at = unwound(of('at'), Int32Array, 3);
	const picture = unwound(of('picture'), Int32Array, 2);
	const index = unwound(of('index'), Uint16Array);
	const [layer, step, tint, up] = [of('layer'), of('step'), of('tint'), of('up')];
	const ways = new Int8Array(up.buffer, up.byteOffset, up.length);
	let [corner, word] = [0, 0];
	return pieces.map(({ corners, words, ball }) => {
		const own = at.subarray(corner * 3, (corner + corners) * 3);
		const long = own.some((v) => v > LARGE || v < -LARGE);
		const position = long ? Float32Array.from(own) : new Int16Array(corners * 4);
		const skin = new Int16Array(corners * 4);
		for (let i = 0; i < corners; i++) {
			const v = corner + i;
			if (!long) for (let k = 0; k < 3; k++) position[i * 4 + k] = own[i * 3 + k]!;
			skin[i * 4] = picture[v * 2]!;
			skin[i * 4 + 1] = picture[v * 2 + 1]!;
			skin[i * 4 + 2] = layer[v]!;
			skin[i * 4 + 3] = 2 ** step[v]!;
		}
		const sheet: Sheet = {
			rows: [
				{ name: 'position', array: position, size: long ? 3 : 4 },
				{
					...{ name: 'normal', size: 4, unit: true },
					array: woven(ways, new Int8Array(corners * 4), corner, layer.length)
				},
				{ name: 'aSkin', array: skin, size: 4 },
				{
					...{ name: 'aTint', size: 4, unit: true },
					array: woven(tint, new Uint8Array(corners * 4), corner, layer.length)
				}
			],
			index: index.slice(word, word + words),
			ball
		};
		corner += corners;
		word += words;
		return sheet;
	});
}

/** The bodies of a building, for whoever walks into them. */
export function blocksOf(arrays: Arrays): Block[] {
	const points = unwound(arrays.cut as Uint8Array, Int32Array, 2);
	const heights = unwound(arrays.cutHigh as Uint8Array, Int32Array, 2);
	let at = 0;
	return Array.from(arrays.cutMany as Uint8Array, (many, i): Block => {
		const ring: Ring = Array.from({ length: many }, (_, k) => [
			points[(at + k) * 2]! / BODY,
			points[(at + k) * 2 + 1]! / BODY
		]);
		at += many;
		return { rings: [ring], low: heights[i * 2]! / BODY, high: heights[i * 2 + 1]! / BODY };
	});
}
