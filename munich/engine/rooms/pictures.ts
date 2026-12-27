// Pictures for a room's surfaces, drawn by code. There is no way in for a photograph.
import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	SRGBColorSpace,
	type Texture
} from 'three';
import type { V3 } from './contract';

const toByte = (v: number) => {
	const c = Math.min(Math.max(v, 0), 1);
	return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255);
};

function wrapped<T extends Texture>(t: T): T {
	t.wrapS = t.wrapT = RepeatWrapping;
	t.anisotropy = 8;
	t.minFilter = LinearMipmapLinearFilter;
	t.magFilter = LinearFilter;
	t.generateMipmaps = true;
	return t;
}

export function drawn(width: number, height: number, at: (u: number, v: number) => V3): Texture {
	const data = new Uint8Array(width * height * 4);
	for (let y = 0, i = 0; y < height; y++)
		for (let x = 0; x < width; x++, i += 4) {
			const c = at((x + 0.5) / width, (y + 0.5) / height);
			data[i] = toByte(c[0]);
			data[i + 1] = toByte(c[1]);
			data[i + 2] = toByte(c[2]);
			data[i + 3] = 255;
		}
	const t = wrapped(new DataTexture(data, width, height));
	t.colorSpace = SRGBColorSpace;
	t.needsUpdate = true;
	return t;
}
