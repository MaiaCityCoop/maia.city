// The patchiness of grass as one small picture that fits itself on all sides. Blades read it when
// they are placed and the ground when it is coloured, at several sizes, so both know of the same
// dry spot. Red and green are spread evenly from 0 to 1: a quarter of the ground is below 0.25.
import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat
} from 'three';

export const SIDE = 256;

/** A steady dice roll for a whole-numbered place. */
export function roll(x: number, y: number, seed: number): number {
	let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647 / 7);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const soft = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Soft lumps, `cells` to a side, the last beside the first. */
function lumps(u: number, v: number, cells: number, seed: number): number {
	const [x, y] = [u * cells, v * cells];
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [f, g] = [soft(x - i), soft(y - j)];
	const at = (a: number, b: number) => roll((i + a) % cells, (j + b) % cells, seed);
	return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g;
}

function layered(u: number, v: number, cells: number, rounds: number, seed: number): number {
	let [sum, strong] = [0, 1];
	for (let k = 0; k < rounds; k++) {
		sum += lumps(u, v, cells << k, seed + k) * strong;
		strong *= 0.56;
	}
	return sum;
}

/** Tussocks: round, each with its own strength, most of them weak. */
function tussock(u: number, v: number, cells: number): number {
	const [x, y] = [u * cells, v * cells];
	const [i, j] = [Math.floor(x), Math.floor(y)];
	let most = 0;
	for (let b = -1; b <= 1; b++)
		for (let a = -1; a <= 1; a++) {
			const [p, q] = [(i + a + cells) % cells, (j + b + cells) % cells];
			const away = Math.hypot(i + a + roll(p, q, 91) - x, j + b + roll(p, q, 92) - y);
			const strong = roll(p, q, 93) ** 2.2;
			const wide = 0.45 + 0.6 * roll(p, q, 94);
			most = Math.max(most, strong * Math.max(1 - (away / wide) ** 2, 0));
		}
	return most;
}

/** The same values in the same order, but spread evenly. */
function evenly(values: Float32Array): Uint8Array {
	const order = Array.from(values.keys()).sort((a, b) => values[a]! - values[b]!);
	const out = new Uint8Array(values.length);
	order.forEach((at, place) => (out[at] = Math.floor((place / values.length) * 256)));
	return out;
}

/** Red: broad lumps, a quarter wide. Green: smaller ones. Blue: grain. Alpha: tussocks. */
export function patches(): Uint8Array {
	const n = SIDE * SIDE;
	const [broad, small] = [new Float32Array(n), new Float32Array(n)];
	const out = new Uint8Array(n * 4);
	for (let j = 0; j < SIDE; j++)
		for (let i = 0; i < SIDE; i++) {
			const [u, v, at] = [i / SIDE, j / SIDE, j * SIDE + i];
			broad[at] = layered(u, v, 4, 5, 3);
			small[at] = layered(u, v, 9, 4, 17);
			out[at * 4 + 2] = Math.min((layered(u, v, 64, 2, 31) / 1.56) * 256, 255);
			out[at * 4 + 3] = tussock(u, v, 24) * 255;
		}
	[broad, small].forEach((lump, c) => evenly(lump).forEach((v, at) => (out[at * 4 + c] = v)));
	return out;
}

let kept: DataTexture | undefined;

/** One picture for every meadow there is. */
export function patchTexture(): DataTexture {
	kept ??= drawn();
	return kept;
}

function drawn(): DataTexture {
	const texture = new DataTexture(patches(), SIDE, SIDE, RGBAFormat);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = 4;
	texture.needsUpdate = true;
	return texture;
}
