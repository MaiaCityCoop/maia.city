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
		{ a: [0.078, 0.95, 0], r: [w ? 0.094 : 0.078, 0.1, 0.078], k: 0.05 },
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
		{ a: [0.03, 1.515, 0.03], b: [0.15, 1.426, 0.018], r: [0.03, 0.033], k: 0.045 },
		{ a: [0, 1.45, 0.02], b: [0, 1.6, 0.008], r: w ? [0.05, 0.044] : [0.059, 0.053], k: 0.03 }
	];
}

/** Above the armpit arm and trunk are one; below it each goes on alone. */
export const apart = (y: number): number => 0.25 * (1 - soft(1.335, 1.41, y));

export function armOf(sex: Sex): Lump[] {
	const k = sex === 'woman' ? 0.88 : 1;
	return [
		{ a: [0.183, 1.392, 0.012], r: [0.054 * k, 0.066, 0.059 * k], k: 0.04 },
		{ a: [0.186, 1.385, 0.012], b: [0.191, 1.16, 0.014], r: [0.046 * k, 0.038 * k], k: 0.03 },
		{ a: [0.188, 1.3, -0.006], r: [0.039 * k, 0.08, 0.039 * k], k: 0.03 },
		{ a: [0.19, 1.31, 0.032], r: [0.037 * k, 0.085, 0.036 * k], k: 0.03 },
		{ a: [0.192, 1.14, 0.014], b: [0.194, 0.9, 0], r: [0.038 * k, 0.025 * k], k: 0.03, deep: 1.12 },
		{ a: [0.197, 1.08, 0.004], r: [0.038 * k, 0.075, 0.042 * k], k: 0.03 }
	];
}

export function legOf(sex: Sex): Lump[] {
	const hip = sex === 'woman' ? 1.05 : 1;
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

/** What makes one face another; 0 is nobody in particular, and most run from -1 to 1. */
export type Face = {
	sex: Sex;
	jaw?: number;
	chin?: number;
	nose?: number;
	/** Width of the nose. */
	wings?: number;
	brow?: number;
	cheek?: number;
	/** Fat under the chin and on the cheeks. */
	full?: number;
	old?: boolean;
};

/** Skull and face, looking to -z. Eyes, brows and lips get their colour in the shader. */
export function headOf(f: Face): Lump[] {
	const { sex, jaw = 0, chin = 0, nose = 0, wings = 0, brow = 0, cheek = 0, full = 0, old } = f;
	const w = sex === 'woman';
	const j = (w ? 0.9 : 1) * (1 + 0.09 * jaw);
	const long = 1 + 0.12 * nose;
	const mouth = 1.5905;
	return [
		...neckOf(sex).slice(1),
		{ a: [0, 1.681, 0.016], r: [0.0735, 0.0815, 0.09], k: 0.03 },
		{ a: [0, 1.692, -0.028], r: [0.056, 0.055, 0.056], k: 0.035 },
		{ a: [0, 1.622, -0.03], r: [0.05 * j, 0.058, 0.05], k: 0.03 },
		{ a: [0, 1.589, -0.056], r: [0.032 * j, 0.034, 0.0315], k: 0.025 },
		// Jaw from below the ear to the chin, the chin, cheek bone, the fat of the cheek.
		{ a: [0.0435 * j, 1.594, -0.012], b: [0.017 * j, 1.557, -0.063], r: [0.0105, 0.012], k: 0.02 },
		{ a: [0, 1.5565 - 0.005 * chin, -0.0745], r: [0.018 * j, 0.0135, 0.0145], k: 0.02 },
		{ a: [0.041, 1.632, -0.056], r: [0.02, 0.0165, 0.02 + 0.003 * cheek], k: 0.02 },
		{ a: [0.034 * j, 1.604, -0.05], r: [0.018, 0.022, 0.018 + 0.006 * full], k: 0.02 },
		...(full > 0
			? [{ a: [0, 1.545, -0.035], r: [0.04, 0.012 + 0.012 * full, 0.034], k: 0.03 } as Lump]
			: []),
		// The brow, and the hollow of the eye under it.
		{
			a: [0.006, 1.6735, -0.0815],
			b: [0.04, 1.676, -0.066],
			r: w ? [0.0085, 0.008] : [0.0105 + 0.002 * brow, 0.0095],
			k: 0.018
		},
		{ a: [0.0315, 1.654, -0.1005], r: [0.0185, 0.0125, 0.0165], k: 0.013, cut: true },
		...(old
			? [{ a: [0.032, 1.638, -0.099], r: [0.014, 0.004, 0.01], k: 0.008, cut: true } as Lump]
			: []),
		// The lids over the ball of the eye.
		{ a: [0.031, 1.653, -0.0732], r: [0.0155, 0.0124, 0.0128], k: 0.006 },
		// The nose: what carries it, bridge, tip and wings.
		{ a: [0, 1.666, -0.077], b: [0, 1.6235, -0.086], r: [0.0085, 0.0122], k: 0.014 },
		{
			a: [0, 1.667, -0.0855],
			b: [0, 1.6285, -0.1015 - 0.003 * nose],
			r: [0.0062, 0.0074],
			k: 0.012
		},
		{
			a: [0, 1.623, -0.1025 * (1 + 0.03 * nose)],
			r: [0.0085 + 0.001 * wings, 0.0075, 0.0095 * long],
			k: 0.007
		},
		{
			a: [0.0098 + 0.0015 * wings, 1.6195, -0.0965],
			r: [0.0062 + 0.0012 * wings, 0.0062, 0.0085],
			k: 0.006
		},
		// Lips, the line between them, and the hollow under the lower one.
		{
			a: [0, mouth + 0.0052, -0.0868],
			b: [0.0165, mouth + 0.002, -0.0795],
			r: [0.0055, 0.0036],
			k: 0.007
		},
		{
			a: [0, mouth - 0.0056, -0.0852],
			b: [0.0145, mouth - 0.0028, -0.0785],
			r: [0.0066, 0.0038],
			k: 0.007
		},
		{
			a: [0, mouth, -0.0955],
			b: [0.023, mouth + 0.0005, -0.0825],
			r: [0.0022, 0.0016],
			k: 0.004,
			cut: true
		},
		{ a: [0, 1.5725, -0.0935], r: [0.015, 0.004, 0.006], k: 0.01, cut: true }
	];
}

/** One ear, for a small skin of its own: the rim, the lobe, the bowl. */
export const earOf = (): Lump[] => [
	{ a: [0.0745, 1.645, 0.013], r: [0.0085, 0.0305, 0.018], k: 0.004 },
	{ a: [0.0735, 1.621, 0.006], r: [0.0062, 0.011, 0.009], k: 0.006 },
	{ a: [0.0845, 1.647, 0.0085], r: [0.0068, 0.018, 0.0095], k: 0.004, cut: true }
];
