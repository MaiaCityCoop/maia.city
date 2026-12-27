// The stuff clouds are made of, computed once and the same on every machine: a tiling block of
// billows (Worley noise carved out of Perlin noise) and of strands. The map of where clouds stand
// is in cloudmap.ts. Both repeat without a seam, so the wind can carry them for ever.
import {
	Data3DTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';

import { cloudMap, MAP } from './cloudmap';
import { Cells, Lattice } from './lattice';

export { Cells, cloudMap, Lattice, MAP };
export const BLOCK = 64;

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const spread = (v: number, a: number, b: number) => clamp((v - a) / (b - a));

/**
 * Red: the great billows of a growing cloud. Green: the small ones on them. Blue: strands, thin and
 * torn, for the side where a cloud comes apart. Alpha is not read.
 */
export function cloudBlock(size = BLOCK): Uint8Array {
	const out = new Uint8Array(size ** 3 * 4).fill(255);
	const big = [4, 8, 16].map((n) => new Cells(n, false, 7 + n));
	const fine = [5, 10, 20].map((n) => new Cells(n, false, 70 + n));
	const [low, middle, high] = [new Lattice(3, 1), new Lattice(6, 2), new Lattice(12, 3)];
	const worley = (from: Cells[], x: number, y: number, z: number) =>
		from[0]!.billow(x, y, z) * 0.6 +
		from[1]!.billow(x, y, z) * 0.27 +
		from[2]!.billow(x, y, z) * 0.13;
	// The small ones are round heads with sharp creases between them, like those of a cauliflower.
	const head = (from: Cells, x: number, y: number, z: number) =>
		1 - (1 - from.billow(x, y, z)) ** 2;
	const heads = (x: number, y: number, z: number) =>
		head(fine[0]!, x, y, z) * 0.54 +
		head(fine[1]!, x, y, z) * 0.28 +
		head(fine[2]!, x, y, z) * 0.18;
	let p = 0;
	for (let k = 0; k < size; k++)
		for (let j = 0; j < size; j++)
			for (let i = 0; i < size; i++) {
				const x = i / size;
				const y = j / size;
				const z = k / size;
				const [a, b, c] = [low.noise(x, y, z), middle.noise(x, y, z), high.noise(x, y, z)];
				const soft = a * 0.6 + b * 0.3 + c * 0.15;
				const billows = worley(big, x, y, z);
				// Perlin joins the billows into one body where it is high and parts them where it is low.
				const shape = billows + (soft * 0.5 + 0.5) * (1 - billows) * 0.55;
				out[p] = Math.round(spread(shape, 0.42, 0.82) * 255);
				out[p + 1] = Math.round(spread(heads(x, y, z), 0.5, 0.92) * 255);
				// Strands run where a noise crosses nothing; another one bends them.
				const [u, v, w] = [x + b * 0.045, y + c * 0.03, z + a * 0.045];
				const [one, two] = [middle.noise(u + 0.41, v, w), high.noise(w, u + 0.13, v + 0.29)];
				const strand = 1 - Math.abs(one) * 1.5 - Math.abs(two) * 1.1;
				out[p + 2] = Math.round(spread(strand * 0.75 + a * 0.35, 0.05, 0.75) * 255);
				p += 4;
			}
	return out;
}

export function blockTexture(data = cloudBlock()): Data3DTexture {
	const texture = new Data3DTexture(data as Uint8Array<ArrayBuffer>, BLOCK, BLOCK, BLOCK);
	texture.format = RGBAFormat;
	texture.type = UnsignedByteType;
	texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.needsUpdate = true;
	return texture;
}

export function mapTexture(data = cloudMap()): DataTexture {
	const texture = new DataTexture(data as Uint8Array<ArrayBuffer>, MAP, MAP, RGBAFormat);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.needsUpdate = true;
	return texture;
}
