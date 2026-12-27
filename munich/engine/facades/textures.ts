// Two pictures the faces need: a tile of noise for plaster, tiles and dirt, made here from numbers,
// and the shops' names and goods, painted in goods/.
import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	type Texture
} from 'three';

export { signs } from './goods/atlas';

const SIZE = 256;

const chance = (x: number, y: number, salt: number) => {
	let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt, 2246822519);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Soft noise that repeats after `across` by `down` cells, at a point in 0..1. */
function soft(x: number, y: number, across: number, down: number, salt: number): number {
	const [u, v] = [x * across, y * down];
	const [i, j] = [Math.floor(u), Math.floor(v)];
	const ease = (t: number) => t * t * (3 - 2 * t);
	const [f, g] = [ease(u - i), ease(v - j)];
	const at = (a: number, b: number) => chance((i + a) % across, (j + b) % down, salt);
	return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g;
}

/** Red: fine grain. Green: large blotches. Blue: streaks that run down. Alpha: middling clouds. */
export function grain(): Texture {
	const data = new Uint8Array(SIZE * SIZE * 4);
	for (let j = 0; j < SIZE; j++)
		for (let i = 0; i < SIZE; i++) {
			const [x, y] = [i / SIZE, j / SIZE];
			const at = (j * SIZE + i) * 4;
			const fine = soft(x, y, 128, 128, 1) * 0.5 + soft(x, y, 64, 64, 2) * 0.5;
			const large = soft(x, y, 4, 4, 3) * 0.6 + soft(x, y, 9, 9, 4) * 0.4;
			const run = soft(x, y, 80, 3, 5) * 0.6 + soft(x, y, 32, 2, 6) * 0.4;
			const cloud = soft(x, y, 12, 12, 7) * 0.5 + soft(x, y, 27, 27, 8) * 0.5;
			[fine, large, run, cloud].forEach((v, k) => (data[at + k] = v * 255));
		}
	const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = 4;
	texture.needsUpdate = true;
	return texture;
}
