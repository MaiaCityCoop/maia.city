// Two pictures the water is painted with, both made here by code: ripples, as slopes that repeat
// without a seam, and the Isar's pebbles, thousands of rounded stones laid over each other.
import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	SRGBColorSpace
} from 'three';
import { lace } from './froth';
import { once } from '../render/once';

/** A steady chance generator: the same stones on every visit. */
export function dice(seed: number): () => number {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function tiled(data: Uint8Array, side: number): DataTexture {
	const t = new DataTexture(data, side, side, RGBAFormat);
	t.wrapS = t.wrapT = RepeatWrapping;
	t.magFilter = LinearFilter;
	t.minFilter = LinearMipmapLinearFilter;
	t.generateMipmaps = true;
	t.anisotropy = 8;
	t.needsUpdate = true;
	return once(t);
}

/** Slopes are told as a byte around 128; this many of its steps are a slope of one. */
export const SLOPE_STEPS = 100;
const RIPPLE_SIDE = 256;

/**
 * Ripples running along the picture's x: red and green are the slopes, blue the height. A sum of
 * waves that all fit the picture a whole number of times. Alpha is the lace of foam.
 */
export function ripples(): DataTexture {
	const n = RIPPLE_SIDE;
	const roll = dice(7);
	const sums = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
	const [sx, sz, high] = sums as [Float32Array, Float32Array, Float32Array];
	for (let w = 0; w < 90; w++) {
		// Most run with the stream, some across it; short ones are many and low.
		const long = 2 + 34 * roll() ** 1.7;
		const way = (roll() + roll() + roll() - 1.5) * 1.35;
		const m = Math.round(long * Math.cos(way));
		const k = Math.round(long * Math.sin(way));
		const size = Math.hypot(m, k);
		if (size < 1) continue;
		const strong = size ** -1.35;
		const turn = roll() * Math.PI * 2;
		const [a, b] = [new Float32Array(n * 2), new Float32Array(n * 2)];
		for (let i = 0; i < n; i++) {
			a[i * 2] = Math.sin((m * i * Math.PI * 2) / n + turn);
			a[i * 2 + 1] = Math.cos((m * i * Math.PI * 2) / n + turn);
			b[i * 2] = Math.sin((k * i * Math.PI * 2) / n);
			b[i * 2 + 1] = Math.cos((k * i * Math.PI * 2) / n);
		}
		for (let j = 0, o = 0; j < n; j++)
			for (let i = 0; i < n; i++, o++) {
				const sin = a[i * 2]! * b[j * 2 + 1]! + a[i * 2 + 1]! * b[j * 2]!;
				const cos = a[i * 2 + 1]! * b[j * 2 + 1]! - a[i * 2]! * b[j * 2]!;
				high[o]! += strong * sin;
				sx[o]! += strong * m * cos;
				sz[o]! += strong * k * cos;
			}
	}
	const spread = (v: Float32Array) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);
	const [slope, height] = [Math.hypot(spread(sx), spread(sz)), spread(high)];
	const out = new Uint8Array(n * n * 4);
	const foam = lace(n);
	const byte = (v: number) => Math.min(Math.max(Math.round(v), 0), 255);
	for (let o = 0; o < n * n; o++) {
		// One in the picture is the mean steepness; the shader says how steep that is.
		out[o * 4] = byte(128 + (sx[o]! / slope) * 45);
		out[o * 4 + 1] = byte(128 + (sz[o]! / slope) * 45);
		out[o * 4 + 2] = byte(128 + (high[o]! / height) * 42);
		out[o * 4 + 3] = foam[o]!;
	}
	return tiled(out, n);
}

const PEBBLE_SIDE = 1024;
/** Metres one repeat of the pebbles spans. */
export const PEBBLES = 2.6;

/** The Isar brings limestone and dolomite, some flint, some red radiolarite, a little gneiss. */
const STONES: [number, number, number, number][] = [
	[178, 172, 158, 30],
	[196, 191, 178, 18],
	[214, 210, 199, 8],
	[150, 147, 138, 18],
	[165, 153, 131, 11],
	[122, 121, 116, 8],
	[92, 93, 92, 4],
	[143, 112, 98, 2],
	[128, 134, 118, 3]
];

/** Colour of the stones, and their height in alpha. */
export function pebbles(): { colour: DataTexture; shape: DataTexture } {
	const n = PEBBLE_SIDE;
	const roll = dice(23);
	const high = new Float32Array(n * n).fill(-1);
	const colour = new Uint8Array(n * n * 4);
	for (let o = 0; o < n * n; o++) {
		const v = 96 + roll() * 46;
		colour.set([v, v * 0.95, v * 0.84, 255], o * 4);
	}
	const total = STONES.reduce((s, [, , , w]) => s + w, 0);
	const perMetre = n / PEBBLES;
	for (let k = 0; k < 12000; k++) {
		// Fine grit first, then the larger stones on top of it.
		const size = k < 5000 ? 0.006 + roll() * 0.011 : 0.011 + 0.052 * roll() ** 3.2;
		const long = size * perMetre;
		const wide = long * (0.58 + 0.36 * roll());
		const turn = roll() * Math.PI;
		const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
		const [cx, cz] = [roll() * n, roll() * n];
		let pick = roll() * total;
		const stone = STONES.find(([, , , w]) => (pick -= w) <= 0) ?? STONES[0]!;
		const shade = 0.86 + roll() * 0.24;
		const foot = roll() * 0.35;
		const vein = roll() < 0.12 ? 2 + roll() * 3 : 0;
		const reach = Math.ceil(long);
		// 0 is an ellipse, 1 nearly a brick.
		const square = 0.08 + roll() * 0.6;
		for (let dz = -reach; dz <= reach; dz++)
			for (let dx = -reach; dx <= reach; dx++) {
				const u = ((dx * cos + dz * sin) / long) ** 2;
				const v = ((dz * cos - dx * sin) / wide) ** 2;
				const r = (u + v) * (1 - square) + (u * u + v * v) * square;
				if (r >= 1) continue;
				const up = foot + Math.sqrt(1 - r) * (0.35 + wide / 14);
				const o = (((cz + dz + n) & (n - 1)) * n + ((cx + dx + n) & (n - 1))) | 0;
				if (up < high[o]!) continue;
				high[o] = up;
				const line = vein && Math.abs(((dx * cos + dz * sin) / vein) % 7) < 0.5 ? 1.22 : 1;
				// Between the stones lies shadow, at their feet some sand.
				const lit = shade * line * (0.52 + 0.48 * Math.min(1, (1 - r) * 3.5));
				colour[o * 4] = Math.min(stone[0] * lit, 255);
				colour[o * 4 + 1] = Math.min(stone[1] * lit, 255);
				colour[o * 4 + 2] = Math.min(stone[2] * lit, 255);
			}
	}
	const shape = new Uint8Array(n * n * 4);
	const at = (i: number, j: number) => high[((j + n) & (n - 1)) * n + ((i + n) & (n - 1))]!;
	for (let j = 0, o = 0; j < n; j++)
		for (let i = 0; i < n; i++, o++) {
			const [ex, ez] = [at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)];
			shape[o * 4] = Math.min(Math.max(128 + ex * 150, 0), 255);
			shape[o * 4 + 1] = Math.min(Math.max(128 + ez * 150, 0), 255);
			shape[o * 4 + 2] = Math.min(Math.max(high[o]! * 90, 0), 255);
			shape[o * 4 + 3] = 255;
		}
	const picture = tiled(colour, n);
	picture.colorSpace = SRGBColorSpace;
	return { colour: picture, shape: tiled(shape, n) };
}
