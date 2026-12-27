// Pictures as plain numbers. Everything wraps round at the edges, because every picture has to fit
// itself; colour is kept as light, not as the eye's scale, so that averages are true.
import { PhotonImage } from '@cf-wasm/photon/node';

/** Any number of channels, one after the other per pixel, square. */
export type Picture = { side: number; of: number; v: Float32Array };

const TO_LIGHT = Float32Array.from({ length: 256 }, (_, i) => {
	const s = i / 255;
	return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
});
export const toEye = (v: number) =>
	v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055;
export const lightOf = (hex: number): [number, number, number] => [
	TO_LIGHT[hex >> 16]!,
	TO_LIGHT[(hex >> 8) & 255]!,
	TO_LIGHT[hex & 255]!
];
export const brightness = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Reads a photograph; colour becomes light, measured maps stay as they are. */
export function read(bytes: Uint8Array, of: 1 | 2 | 3, light: boolean): Picture {
	const image = PhotonImage.new_from_byteslice(bytes);
	const [side, high, raw] = [image.get_width(), image.get_height(), image.get_raw_pixels()];
	image.free();
	// A few scans are not quite square; they are stretched by those few hundredths.
	const line = (y: number) => Math.min(high - 1, Math.floor(((y + 0.5) * high) / side));
	return make(side, of, (x, y, out) => {
		for (let c = 0; c < of; c++) {
			const b = raw[(line(y) * side + x) * 4 + c]!;
			out[c] = light ? TO_LIGHT[b]! : b / 255;
		}
	});
}

export function halve(p: Picture): Picture {
	const side = p.side / 2;
	const v = new Float32Array(side * side * p.of);
	for (let y = 0; y < side; y++)
		for (let x = 0; x < side; x++)
			for (let c = 0; c < p.of; c++) {
				const at = (dx: number, dy: number) =>
					p.v[((y * 2 + dy) * p.side + x * 2 + dx) * p.of + c]!;
				v[(y * side + x) * p.of + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
			}
	return { side, of: p.of, v };
}
export const fit = (p: Picture, side: number): Picture =>
	p.side <= side ? p : fit(halve(p), side);

export const wrap = (i: number, n: number) => ((i % n) + n) % n;

export function make(side: number, of: number, f: (x: number, y: number, out: number[]) => void) {
	const v = new Float32Array(side * side * of);
	const out: number[] = Array(of).fill(0);
	for (let y = 0; y < side; y++)
		for (let x = 0; x < side; x++) {
			f(x, y, out);
			v.set(out, (y * side + x) * of);
		}
	return { side, of, v };
}

/** The value between four pixels, at a place in pixels. */
export function between(p: Picture, x: number, y: number, c = 0): number {
	const [x0, y0] = [Math.floor(x), Math.floor(y)];
	const [fx, fy] = [x - x0, y - y0];
	const at = (dx: number, dy: number) =>
		p.v[(wrap(y0 + dy, p.side) * p.side + wrap(x0 + dx, p.side)) * p.of + c]!;
	return (
		(at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
	);
}

function blurLines(p: Picture, reach: number, across: boolean): Picture {
	const { side, of } = p;
	const v = new Float32Array(p.v.length);
	const index = (line: number, i: number, c: number) =>
		(across ? line * side + wrap(i, side) : wrap(i, side) * side + line) * of + c;
	for (let line = 0; line < side; line++)
		for (let c = 0; c < of; c++) {
			let sum = 0;
			for (let i = -reach; i <= reach; i++) sum += p.v[index(line, i, c)]!;
			for (let i = 0; i < side; i++) {
				v[index(line, i, c)] = sum / (2 * reach + 1);
				sum += p.v[index(line, i + reach + 1, c)]! - p.v[index(line, i - reach, c)]!;
			}
		}
	return { side, of, v };
}
/** Three plain averages in a row come close to a soft lens. */
export function blur(p: Picture, reach: number): Picture {
	let out = p;
	for (let i = 0; i < 3; i++) out = blurLines(blurLines(out, reach, true), reach, false);
	return out;
}

export function means(p: Picture): number[] {
	const sum = Array<number>(p.of).fill(0);
	for (let i = 0; i < p.v.length; i++) sum[i % p.of]! += p.v[i]!;
	return sum.map((s) => s / (p.side * p.side));
}

/** The slopes of a relief in metres, as the sideways lean of its surface, right and up. */
export function leanOf(height: Picture, metres: number): Picture {
	const { side } = height;
	const step = (2 * metres) / side;
	return make(side, 2, (x, y, out) => {
		const dx = (between(height, x + 1, y) - between(height, x - 1, y)) / step;
		const dy = (between(height, x, y - 1) - between(height, x, y + 1)) / step;
		const long = Math.hypot(dx, dy, 1);
		out[0] = -dx / long;
		out[1] = -dy / long;
	});
}

/** Noise that fits itself: `cells` lumps along a side, `octaves` finer copies on top. */
export function noise(x: number, y: number, side: number, cells: number, octaves = 4, seed = 0) {
	let [sum, strength, total] = [0, 1, 0];
	for (let o = 0, n = cells; o < octaves; o++, n *= 2, strength /= 2) {
		const [u, v] = [(x / side) * n, (y / side) * n];
		const [i, j] = [Math.floor(u), Math.floor(v)];
		const soft = (t: number) => t * t * (3 - 2 * t);
		const [fx, fy] = [soft(u - i), soft(v - j)];
		const at = (a: number, b: number) => dice(wrap(i + a, n), wrap(j + b, n), seed + o);
		sum +=
			strength *
			((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) +
				(at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy);
		total += strength;
	}
	return sum / total;
}
export function dice(a: number, b: number, c = 0): number {
	let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 1911520717);
	return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
}

/** Writes four channels of bytes as a picture file the browser can read. */
export async function write(rgba: Uint8Array, side: number, quality: number): Promise<Uint8Array> {
	const image = new PhotonImage(rgba, side, side);
	const png = image.get_bytes();
	image.free();
	return new Uint8Array(await new Bun.Image(png).webp({ quality }).bytes());
}
