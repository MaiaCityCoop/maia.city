// How the baked light lies in its file. A grid of points fills the room; at each of them, for every
// kind of light (sky, land, each sun, the lamps), stand the mean light from all sides and the side
// most of it comes from. Six bytes each, written as steps from the neighbour so that they pack well.
import type { Arrays } from '../../city/pack';
import type { V3 } from './contract';

/** Doublings of brightness one byte spans, below a set's own brightest point. */
export const SPAN = 17;
export const PER_POINT = 6;

export type LightMeta = {
	room: string;
	/** Corner of the grid in the room's metres, and metres from point to point. */
	min: V3;
	cell: number;
	/** Points along x, y and z. */
	size: V3;
	sets: {
		name: string;
		/** Brightest value of the set. */
		top: number;
		/** Mean brightness where people stand, for the eye that adapts. */
		key: number;
	}[];
	/** Seconds of one processor the bake took, and the rays it sent. */
	took?: number;
	rays?: number;
};

/** `mean` holds rgb and `lean` a vector no longer than 1 per point: where the light comes from. */
export type Baked = { mean: Float32Array; lean: Float32Array };

export function encode(sets: readonly Baked[], tops: readonly number[]): Uint8Array {
	const count = sets[0]!.mean.length / 3;
	const out = new Uint8Array(sets.length * count * PER_POINT);
	let at = 0;
	sets.forEach(({ mean, lean }, s) => {
		for (let plane = 0; plane < PER_POINT; plane++) {
			let before = 0;
			for (let i = 0; i < count; i++) {
				const byte =
					plane < 3 ? dim(mean[i * 3 + plane]! / tops[s]!) : side(lean[i * 3 + plane - 3]!);
				out[at++] = (byte - before) & 255;
				before = byte;
			}
		}
	});
	return out;
}
const dim = (v: number) =>
	v <= 0 ? 0 : Math.round(Math.min(Math.max(1 + Math.log2(v) / SPAN, 0), 1) * 255);
const side = (v: number) => Math.round(Math.min(Math.max(v, -1), 1) * 127) + 128;

/** Undoes the steps, in place and once: afterwards every byte stands for itself. */
export function unroll(bytes: Uint8Array, count: number): Uint8Array {
	for (let at = 0; at < bytes.length; at += count)
		for (let i = 1; i < count; i++) bytes[at + i] = (bytes[at + i]! + bytes[at + i - 1]!) & 255;
	return bytes;
}

export const BRIGHT = Float32Array.from({ length: 256 }, (_, i) =>
	i ? 2 ** ((i / 255 - 1) * SPAN) : 0
);

export type LightFile = { meta: LightMeta; arrays: Arrays };
