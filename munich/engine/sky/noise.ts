// The stuff clouds are made of, computed once and the same on every machine: a tiling block of
// billows (Worley noise carved out of Perlin noise) and a tiling map of where clouds stand. Both
// repeat without a seam, so the wind can carry them for ever.
import {
	Data3DTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	RGFormat,
	UnsignedByteType
} from 'three';

export const BLOCK = 64;
export const MAP = 512;

/** An even spread of whole numbers from three whole numbers. */
function hash(x: number, y: number, z: number, seed: number): number {
	let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 58);
	h = Math.imul(h ^ (h >>> 13) ^ Math.imul(seed, 1274126177), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 2246822519);
	return (h ^ (h >>> 13)) >>> 0;
}

const wrap = (v: number, n: number) => ((v % n) + n) % n;
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** One of the twelve directions to the middle of a cube's edges, times the way there. */
function grad(h: number, x: number, y: number, z: number): number {
	const k = h % 12;
	const u = k < 8 ? x : y;
	const v = k < 4 ? y : k === 8 || k === 11 ? x : z;
	return (h & 16 ? u : -u) + (h & 32 ? v : -v);
}

/** Perlin noise that repeats after `n` cells, about -1..1; its random directions are made once. */
export class Lattice {
	private at: Uint8Array;
	constructor(
		readonly n: number,
		seed: number
	) {
		this.at = new Uint8Array(n * n * n);
		for (let k = 0, p = 0; k < n; k++)
			for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.at[p++] = hash(i, j, k, seed);
	}

	/** x, y and z run from 0 to 1 over the whole pattern. */
	noise(x: number, y: number, z: number): number {
		const { n, at } = this;
		const px = x * n;
		const py = y * n;
		const pz = z * n;
		const i = Math.floor(px);
		const j = Math.floor(py);
		const k = Math.floor(pz);
		const a = px - i;
		const b = py - j;
		const c = pz - k;
		const u = fade(a);
		const v = fade(b);
		const i0 = wrap(i, n);
		const i1 = i0 + 1 === n ? 0 : i0 + 1;
		const j0 = wrap(j, n) * n;
		const j1 = j0 + n === n * n ? 0 : j0 + n;
		const k0 = wrap(k, n) * n * n;
		const k1 = k0 + n * n === n * n * n ? 0 : k0 + n * n;
		const low = mix(
			mix(grad(at[k0 + j0 + i0]!, a, b, c), grad(at[k0 + j0 + i1]!, a - 1, b, c), u),
			mix(grad(at[k0 + j1 + i0]!, a, b - 1, c), grad(at[k0 + j1 + i1]!, a - 1, b - 1, c), u),
			v
		);
		const high = mix(
			mix(grad(at[k1 + j0 + i0]!, a, b, c - 1), grad(at[k1 + j0 + i1]!, a - 1, b, c - 1), u),
			mix(
				grad(at[k1 + j1 + i0]!, a, b - 1, c - 1),
				grad(at[k1 + j1 + i1]!, a - 1, b - 1, c - 1),
				u
			),
			v
		);
		return mix(low, high, fade(c));
	}
}

/** One random point per cell, as offsets: made once, so that looking for the nearest is cheap. */
export class Cells {
	private at: Float32Array;
	constructor(
		readonly n: number,
		readonly flat: boolean,
		seed: number
	) {
		const deep = flat ? 1 : n;
		this.at = new Float32Array(n * n * deep * 3);
		for (let k = 0, p = 0; k < deep; k++)
			for (let j = 0; j < n; j++)
				for (let i = 0; i < n; i++)
					for (let c = 0; c < 3; c++) this.at[p++] = hash(i, j, k, seed + c * 17) / 4294967296;
	}

	/** 1 at a cell's point, falling to 0 a cell away from every point: a billow. */
	billow(x: number, y: number, z: number): number {
		const { n, at, flat } = this;
		const px = x * n;
		const py = y * n;
		const pz = z * n;
		const i = Math.floor(px);
		const j = Math.floor(py);
		const k = flat ? 0 : Math.floor(pz);
		const deep = flat ? 0 : 1;
		let best = 1;
		for (let c = -deep; c <= deep; c++) {
			const slab = flat ? 0 : wrap(k + c, n) * n;
			for (let b = -1; b <= 1; b++) {
				const row = (slab + wrap(j + b, n)) * n;
				for (let a = -1; a <= 1; a++) {
					const cell = (row + wrap(i + a, n)) * 3;
					const dx = i + a + at[cell]! - px;
					const dy = j + b + at[cell + 1]! - py;
					const dz = flat ? 0 : k + c + at[cell + 2]! - pz;
					const d = dx * dx + dy * dy + dz * dz;
					if (d < best) best = d;
				}
			}
		}
		return 1 - Math.sqrt(best);
	}
}

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const spread = (v: number, a: number, b: number) => clamp((v - a) / (b - a));

/** Red: the shape of clouds, soft and billowing. Green: the fine curls that eat at their edges. */
export function cloudBlock(size = BLOCK): Uint8Array {
	const out = new Uint8Array(size ** 3 * 2);
	const big = [4, 8, 16].map((n) => new Cells(n, false, 7 + n));
	const fine = [5, 10, 20].map((n) => new Cells(n, false, 70 + n));
	const [low, middle, high] = [new Lattice(3, 1), new Lattice(6, 2), new Lattice(12, 3)];
	const worley = (from: Cells[], x: number, y: number, z: number) =>
		from[0]!.billow(x, y, z) * 0.6 +
		from[1]!.billow(x, y, z) * 0.27 +
		from[2]!.billow(x, y, z) * 0.13;
	let p = 0;
	for (let k = 0; k < size; k++)
		for (let j = 0; j < size; j++)
			for (let i = 0; i < size; i++) {
				const x = i / size;
				const y = j / size;
				const z = k / size;
				const soft =
					low.noise(x, y, z) * 0.6 + middle.noise(x, y, z) * 0.3 + high.noise(x, y, z) * 0.15;
				const billows = worley(big, x, y, z);
				// Perlin joins the billows into one body where it is high and parts them where it is low.
				const shape = billows + (soft * 0.5 + 0.5) * (1 - billows) * 0.55;
				out[p++] = Math.round(spread(shape, 0.42, 0.82) * 255);
				out[p++] = Math.round(spread(worley(fine, x, y, z), 0.2, 0.7) * 255);
			}
	return out;
}

/** Turns any values into ranks: afterwards a share c of the map is higher than 1 - c. */
function even(values: Float32Array): Float32Array {
	const bins = new Uint32Array(8192);
	let [least, most] = [Infinity, -Infinity];
	for (const v of values) {
		least = Math.min(least, v);
		most = Math.max(most, v);
	}
	const bin = (v: number) => Math.min(Math.floor(((v - least) / (most - least)) * 8191), 8191);
	for (const v of values) bins[bin(v)]!++;
	for (let i = 1; i < bins.length; i++) bins[i]! += bins[i - 1]!;
	return values.map((v) => bins[bin(v)]! / values.length);
}

/**
 * Where clouds stand, as ranks, so the share of the sky they cover can be asked for.
 * Red: separate heaps of fair weather. Green: broad sheets. Blue: how tall a place grows.
 */
export function cloudMap(size = MAP): Uint8Array {
	const heaps = new Float32Array(size * size);
	const sheets = new Float32Array(size * size);
	const tall = new Float32Array(size * size);
	const near = new Cells(6, true, 11);
	const small = new Cells(13, true, 12);
	const [bendX, bendY] = [new Lattice(8, 31), new Lattice(8, 32)];
	const [wide, wider, rough] = [new Lattice(6, 22), new Lattice(3, 21), new Lattice(24, 24)];
	const sheet = [4, 9, 20, 44].map((n) => new Lattice(n, 21 + n));
	const [hills, bumps] = [new Lattice(5, 29), new Lattice(14, 30)];
	for (let j = 0, at = 0; j < size; j++)
		for (let i = 0; i < size; i++, at++) {
			const x = i / size;
			const y = j / size;
			// The heaps' cells are bent by noise, or their round walls would show.
			const bx = x + bendX.noise(x, y, 0.3) * 0.025;
			const by = y + bendY.noise(x, y, 0.3) * 0.025;
			heaps[at] =
				near.billow(bx, by, 0) * 0.7 +
				small.billow(bx, by, 0) * 0.22 +
				wider.noise(x, y, 0.4) * 0.3 +
				wide.noise(x, y, 0.4) * 0.2 +
				rough.noise(x, y, 0.4) * 0.05;
			sheets[at] =
				sheet[0]!.noise(x, y, 0.4) * 0.6 +
				sheet[1]!.noise(x, y, 0.4) * 0.32 +
				sheet[2]!.noise(x, y, 0.4) * 0.16 +
				sheet[3]!.noise(x, y, 0.4) * 0.07;
			tall[at] = hills.noise(x, y, 0.4) * 0.6 + bumps.noise(x, y, 0.4) * 0.4;
		}
	const maps = [even(heaps), even(sheets), even(tall)];
	const out = new Uint8Array(size * size * 4).fill(255);
	for (let i = 0; i < size * size; i++)
		for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(maps[c]![i]! * 255);
	return out;
}

export function blockTexture(data = cloudBlock()): Data3DTexture {
	const texture = new Data3DTexture(data as Uint8Array<ArrayBuffer>, BLOCK, BLOCK, BLOCK);
	texture.format = RGFormat;
	texture.type = UnsignedByteType;
	texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.unpackAlignment = 1;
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
