// What lies under skin and clothes, as swellings of a person of 1.76 m standing upright. The right
// half is written down; the field knows the left one is the same.
import { type Lump, soft } from './field';

export type Sex = 'man' | 'woman';

/** Hips, belly, chest, shoulder blades, collar bones and the neck. */
export function trunkOf(sex: Sex): Lump[] {
	const w = sex === 'woman';
	const list: Lump[] = [
		{ a: [0, 0.97, 0.004], r: [w ? 0.152 : 0.138, 0.11, 0.098], k: 0.05 },
		{ a: [0, 1.12, -0.004], r: [w ? 0.118 : 0.142, 0.15, w ? 0.092 : 0.101], k: 0.05 },
		{ a: [0, 1.3, 0.004], r: [w ? 0.128 : 0.15, 0.18, w ? 0.098 : 0.106], k: 0.05 },
		{ a: [0, 1.41, 0.018], r: [0.13, 0.075, 0.074], k: 0.05 },
		// Buttock, hip bone, chest, shoulder blade.
		{ a: [0.066, 0.915, 0.05], r: [0.08, w ? 0.092 : 0.085, 0.078], k: 0.04 },
		{ a: [0.078, 0.95, 0], r: [w ? 0.087 : 0.078, 0.1, 0.078], k: 0.05 },
		{ a: [0.07, 1.325, -0.056], r: [0.078, 0.062, w ? 0.042 : 0.05], k: 0.04 },
		{ a: [0.09, 1.32, 0.045], r: [0.078, 0.12, 0.055], k: 0.04 }
	];
	if (w) list.push({ a: [0.066, 1.283, -0.078], r: [0.056, 0.054, 0.05], k: 0.03 });
	return [...list, ...neckOf(sex)];
}

/** The neck, and the muscle that slopes from it to the shoulder. */
export function neckOf(sex: Sex): Lump[] {
	const w = sex === 'woman';
	return [
		{ a: [0.03, 1.497, 0.03], b: [0.15, 1.412, 0.018], r: [0.03, 0.031], k: 0.038 },
		{ a: [0, 1.45, 0.02], b: [0, 1.6, 0.008], r: w ? [0.048, 0.042] : [0.057, 0.051], k: 0.03 }
	];
}

/** Above the armpit arm and trunk are one; below it each goes on alone. */
export const apart = (y: number): number => 0.25 * (1 - soft(1.335, 1.41, y));

export function armOf(sex: Sex): Lump[] {
	const k = sex === 'woman' ? 0.84 : 1;
	return [
		{ a: [0.176, 1.355, 0.012], r: [0.051 * k, 0.07, 0.054 * k], k: 0.045 },
		{ a: [0.183, 1.34, 0.012], b: [0.191, 1.16, 0.014], r: [0.045 * k, 0.038 * k], k: 0.035 },
		{ a: [0.188, 1.3, -0.006], r: [0.039 * k, 0.08, 0.039 * k], k: 0.03 },
		{ a: [0.19, 1.31, 0.032], r: [0.037 * k, 0.085, 0.036 * k], k: 0.03 },
		{ a: [0.192, 1.14, 0.014], b: [0.194, 0.9, 0], r: [0.038 * k, 0.025 * k], k: 0.03, deep: 1.12 },
		{ a: [0.197, 1.08, 0.004], r: [0.038 * k, 0.075, 0.042 * k], k: 0.03 }
	];
}

export function legOf(sex: Sex): Lump[] {
	const hip = sex === 'woman' ? 1.02 : 1;
	return [
		{ a: [0.088, 0.9, 0.004], b: [0.091, 0.52, -0.004], r: [0.081 * hip, 0.052], k: 0.03 },
		{ a: [0.1, 0.74, -0.024], r: [0.062 * hip, 0.16, 0.06], k: 0.03 },
		{ a: [0.088, 0.74, 0.03], r: [0.058, 0.16, 0.052], k: 0.03 },
		{ a: [0.091, 0.5, -0.03], r: [0.037, 0.048, 0.028], k: 0.025 },
		{ a: [0.091, 0.49, 0], b: [0.091, 0.1, 0.012], r: [0.048, 0.03], k: 0.03 },
		{ a: [0.086, 0.36, 0.034], r: [0.044, 0.1, 0.042], k: 0.03 },
		{ a: [0.102, 0.375, 0.026], r: [0.037, 0.088, 0.038], k: 0.03 }
	];
}

/** The head as an egg, for the shade it throws on the shoulders. */
export const SKULL: Lump = { a: [0, 1.66, 0], r: [0.077, 0.112, 0.1], k: 0.02 };
