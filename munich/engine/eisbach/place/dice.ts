// Chance that never changes: the same seed always throws the same numbers, so the same leaf hangs
// at the same twig in every film. And the few steps of vector arithmetic the growers share.
import { chance } from '../../plants/species';

export type V3 = [number, number, number];

export class Dice {
	private n = 0;
	constructor(private readonly seed: number) {}
	/** 0 to 1. */
	next(): number {
		return chance(this.seed * 1.37 + 0.71, ++this.n);
	}
	/** Between -1 and 1. */
	swing(): number {
		return this.next() * 2 - 1;
	}
	between(a: number, b: number): number {
		return a + (b - a) * this.next();
	}
	pick<T>(list: readonly T[]): T {
		return list[Math.min(Math.floor(this.next() * list.length), list.length - 1)]!;
	}
}

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
export const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};

/** Soft noise over a plane, 0 to 1: the script's own, for worn edges and uneven ground. */
export function noise(x: number, z: number): number {
	const [i, j] = [Math.floor(x), Math.floor(z)];
	const [f, g] = [smooth(0, 1, x - i), smooth(0, 1, z - j)];
	return mix(
		mix(chance(i, j), chance(i + 1, j), f),
		mix(chance(i, j + 1), chance(i + 1, j + 1), f),
		g
	);
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** A colour as written (sRGB) as bytes of the square root of its linear value: dark tones, and
 * there are only dark tones here, keep their steps. */
export const stored = (hex: number): V3 =>
	[16, 8, 0].map((s) => Math.round(Math.sqrt(linear(((hex >> s) & 255) / 255)) * 255)) as V3;
