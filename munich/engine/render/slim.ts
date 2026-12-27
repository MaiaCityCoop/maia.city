// Makes a picture smaller before it goes to the card. Half as wide and half as high is exactly the
// first of the smaller copies the card would make itself, so a wall looks the same from a few steps
// away and takes a quarter of the memory; only close by it is softer.
import {
	BufferAttribute,
	type CanvasTexture,
	type DataArrayTexture,
	type DataTexture,
	SRGBColorSpace,
	type Texture
} from 'three';

type Image = { data: Uint8Array | null; width: number; height: number; depth?: number };

/** Light of each byte of a picture made for the screen, and the way back. */
const LIGHT = Float32Array.from({ length: 256 }, (_, i) => {
	const v = i / 255;
	return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
const FINE = 4095;
const BYTE = Uint8Array.from({ length: FINE + 1 }, (_, i) => {
	const v = i / FINE;
	return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
});

/** One layer at half its size; `lit` for colours as a screen shows them, whose alpha is plain. */
function half(from: Uint8Array, w: number, h: number, channels: number, lit: boolean): Uint8Array {
	const [wide, high] = [Math.max(w >> 1, 1), Math.max(h >> 1, 1)];
	const out = new Uint8Array(wide * high * channels);
	const right = w > 1 ? channels : 0;
	const down = h > 1 ? w * channels : 0;
	const colours = lit ? Math.min(channels, 3) : 0;
	for (let y = 0, o = 0; y < high; y++)
		for (let x = 0; x < wide; x++) {
			let i = (y * (h > 1 ? 2 : 1) * w + x * (w > 1 ? 2 : 1)) * channels;
			for (let c = 0; c < channels; c++, i++, o++) {
				const [a, b, d, e] = [from[i]!, from[i + right]!, from[i + down]!, from[i + down + right]!];
				out[o] =
					c < colours
						? BYTE[((LIGHT[a]! + LIGHT[b]! + LIGHT[d]! + LIGHT[e]!) * FINE * 0.25 + 0.5) | 0]!
						: (a + b + d + e + 2) >> 2;
			}
		}
	return out;
}

/** One layer halved so many `times`, as slim() does it. */
export function halved(
	from: Uint8Array,
	width: number,
	height: number,
	times: number,
	channels = 4,
	lit = false
): Uint8Array {
	let layer = from;
	for (let t = 0; t < times; t++)
		layer = half(layer, Math.max(width >> t, 1), Math.max(height >> t, 1), channels, lit);
	return layer;
}

/** Whether a texture is a picture, and not a table whose numbers a shader reads one by one. */
function isPicture(texture: Texture): texture is DataTexture | DataArrayTexture {
	const { isDataTexture, isDataArrayTexture } = texture as Partial<DataTexture & DataArrayTexture>;
	const { data } = (texture.image ?? {}) as Partial<Image>;
	return (
		!!(isDataTexture || isDataArrayTexture) &&
		texture.generateMipmaps &&
		!texture.userData.exact &&
		data instanceof Uint8Array
	);
}

/** Letters are read from closer by than stone, so a painted sheet may be so many times longer. */
const LETTERS = 4;

/** A sheet of signs at half its size. The live boards are smaller than this and painted again and
 * again, so they are left alone; so are the shop windows (the only sheet with its alpha multiplied
 * in), whose shader reads the widths of the names out of single pixels. */
function halfSheet(texture: Texture, longest: number): void {
	const from = texture.image as HTMLCanvasElement;
	if (Math.max(from.width, from.height) <= longest) return;
	if (!texture.generateMipmaps || texture.premultiplyAlpha || texture.userData.exact) return;
	const to = document.createElement('canvas');
	[to.width, to.height] = [from.width >> 1, from.height >> 1];
	to.getContext('2d')!.drawImage(from, 0, 0, to.width, to.height);
	texture.image = to;
	texture.needsUpdate = true;
}

/** Halves a picture until neither side is longer than `side`, layer by layer. One whose shader
 * counts its texels says so with `userData.exact`. */
export function* slim(texture: Texture, side: number): Generator<void, void> {
	if ((texture as Partial<CanvasTexture>).isCanvasTexture)
		return halfSheet(texture, side * LETTERS);
	if (!isPicture(texture)) return;
	const { data, width, height, depth } = texture.image as Image;
	const times = Math.ceil(Math.log2(Math.max(width, height) / side));
	if (!(times > 0)) return;
	const layers = depth ?? 1;
	const each = data!.length / layers;
	const channels = each / (width * height);
	const lit = texture.colorSpace === SRGBColorSpace;
	const [w, h] = [Math.max(width >> times, 1), Math.max(height >> times, 1)];
	const out = new Uint8Array(w * h * channels * layers);
	for (let k = 0; k < layers; k++) {
		const layer = data!.subarray(k * each, (k + 1) * each);
		out.set(halved(layer, width, height, times, channels, lit), k * w * h * channels);
		yield;
	}
	texture.image = { data: out, width: w, height: h, ...(depth && { depth }) } as never;
	texture.needsUpdate = true;
}

/** The direction of a surface in four bytes instead of twelve, as the houses have it from the start
 * (facades/soup.ts): off by a quarter of a degree at most. Undefined if these numbers say more than
 * a direction. */
export function shortNormal(from: BufferAttribute): BufferAttribute | undefined {
	const { array, count, itemSize } = from;
	if (!(array instanceof Float32Array) || itemSize !== 3) return undefined;
	const out = new Int8Array(count * 4);
	for (let i = 0; i < count; i++)
		for (let c = 0; c < 3; c++) {
			const v = array[i * 3 + c]!;
			if (!(Math.abs(v) <= 1.001)) return undefined;
			out[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, v)) * 127);
		}
	return new BufferAttribute(out, 4, true);
}
