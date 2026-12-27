// The baked water as it lies in the file, and how to read it: square tiles of 32 x 32 one-metre
// cells, each value told as the step from its left neighbour, which packs far smaller. Bake and
// engine share these numbers.
import type { Arrays } from '../../city/pack';

/** Cells along a tile's side, and metres. */
export const TILE = 32;
export const CELLS = TILE * TILE;

/** What each cell knows, and how many steps of the file make one unit of it. */
export const LAYERS = {
	/** Height of the water, metres. */
	level: 200,
	/** The bed over (+) or under (-) that height, metres; the slopes of the banks are not in it. */
	bed: 50,
	/** Metres a second, east and south. */
	flowX: 20,
	flowZ: 20,
	/** Metres to the outline of the water and its gravel, positive inside, up to 12. */
	edge: 8,
	/** Metres the bank runs inland for each metre it rises; 0 is a wall. */
	bank: 20,
	/** 0 earth, 0.5 gravel, 1 dressed stone. */
	stony: 20,
	/** 0 smooth, 1 white water. */
	rough: 40,
	/** How much of the Isar's rise and fall comes here: 1 the Isar, 0.2 streams, 0 a lake. */
	swing: 20
} as const;
export type LayerName = keyof typeof LAYERS;
export const NAMES = Object.keys(LAYERS) as LayerName[];

export type WaterMeta = {
	tiles: number;
	/** Where the first tile of the frame begins, and how many tiles lie side by side. */
	minX: number;
	minZ: number;
	wide: number;
	high: number;
};
/** Things on the gravel for others to plant or for the water to draw. */
export const PROPS = ['stone', 'drift', 'willow'] as const;
export type PropKind = (typeof PROPS)[number];

/** Each value becomes the step from the one before it, so quiet areas become zeros. */
export function squeeze(values: Float32Array, scale: number): Int16Array {
	const out = new Int16Array(values.length);
	let last = 0;
	for (let i = 0; i < values.length; i++) {
		const v = Math.round(values[i]! * scale);
		out[i] = v - last;
		last = v;
	}
	return out;
}

export function unsqueeze(steps: Int16Array, scale: number): Float32Array {
	const out = new Float32Array(steps.length);
	let sum = 0;
	for (let i = 0; i < steps.length; i++) {
		sum += steps[i]!;
		out[i] = sum / scale;
	}
	return out;
}

/** All layers, tile after tile, row after row. */
export type Fields = Record<LayerName, Float32Array>;

/** `last` for whoever is the last to need the steps: each layer's go as soon as it is unpacked, or
 * all of them would lie beside the 75 MB they become. */
export const readFields = (arrays: Arrays, last = false): Fields =>
	Object.fromEntries(
		NAMES.map((n) => {
			const field = unsqueeze(arrays[n] as Int16Array, LAYERS[n]);
			if (last) delete arrays[n];
			return [n, field];
		})
	) as Fields;

/** Lets go of the steps once all who need the water have read them: they are 37 MB. The outlines and
 * the things on the gravel stay. */
export function forgetSteps(arrays: Arrays): void {
	for (const name of NAMES) delete arrays[name];
}
