// What lies under the skin of a person of 1.78 m, as swellings: trunk, limbs, hands, feet, head.
// Written by eye against photographs of people in tight suits; `woman` moves the few that differ.
import { both, type Lump } from './field';
import { B } from './skeleton';

export type Frame = {
	woman: boolean;
	/** 0.9 lean to 1.15 heavy. */
	girth: number;
};
const lump = (
	bone: number,
	a: Lump['a'],
	b: Lump['b'] | null,
	r: Lump['r'],
	more: Partial<Lump> = {}
): Lump => ({ bone, a, ...(b ? { b } : {}), r, ...more });

export function trunkOf({ woman: w, girth: g }: Frame): Lump[] {
	const middle = [
		lump(B.pelvis, [0, 0.97, 0.004], null, [w ? 0.15 : 0.135, 0.1, 0.092 * g]),
		lump(B.belly, [0, 1.12, -0.004], null, [(w ? 0.115 : 0.137) * g, 0.14, 0.09 * g]),
		lump(B.chest, [0, 1.3, 0.004], null, [(w ? 0.125 : 0.142) * g, 0.17, 0.098]),
		lump(B.chest, [0, 1.41, 0.018], null, [0.125, 0.07, 0.07]),
		lump(B.chest, [0, 1.28, 0.062], [0, 1.42, 0.05], [0.05, 0.05], { wide: 1.8 })
	];
	const sides = [
		// Buttock, hip, chest, back of the shoulder, collar to shoulder.
		lump(B.pelvis, [-0.066, 0.915, 0.05], null, [0.077, w ? 0.09 : 0.083, 0.075]),
		lump(B.pelvis, [-0.075, 0.95, 0], null, [w ? 0.085 : 0.072, 0.09, 0.072]),
		lump(B.chest, [-0.068, w ? 1.285 : 1.32, -0.056], null, [
			w ? 0.062 : 0.074,
			0.056,
			w ? 0.046 : 0.048
		]),
		lump(B.chest, [-0.09, 1.3, 0.045], null, [0.07, 0.11, 0.05]),
		lump(B.chest, [-0.045, 1.5, 0.026], [-0.135, 1.455, 0.018], [0.036, 0.042])
	];
	if (w) sides.push(lump(B.chest, [-0.062, 1.29, -0.076], null, [0.047, 0.045, 0.038]));
	return [...middle, ...both(sides), lump(B.neck, [0, 1.46, 0.02], [0, 1.58, 0.004], NECK(w))];
}
const NECK = (w: boolean) => (w ? ([0.054, 0.046] as const) : ([0.063, 0.054] as const));

export function armOf({ woman: w, girth: g }: Frame): Lump[] {
	const k = (w ? 0.86 : 1) * (0.6 + 0.4 * g);
	return [
		lump(B.upperL, [-0.18, 1.432, 0.012], null, [0.054 * k, 0.066, 0.058 * k]),
		lump(B.upperL, [-0.183, 1.4, 0.014], [-0.189, 1.17, 0.016], [0.044 * k, 0.036 * k]),
		lump(B.upperL, [-0.184, 1.3, -0.006], null, [0.037 * k, 0.075, 0.037 * k]),
		lump(B.upperL, [-0.188, 1.31, 0.034], null, [0.036 * k, 0.08, 0.034 * k]),
		lump(B.foreL, [-0.19, 1.15, 0.018], [-0.195, 0.93, 0.002], [0.037 * k, 0.0235 * k], {
			flat: 1.1
		}),
		lump(B.foreL, [-0.197, 1.085, 0.004], null, [0.037 * k, 0.07, 0.041 * k]),
		lump(B.foreL, [-0.19, 1.143, 0.036], null, [0.02, 0.026, 0.018])
	];
}

export function legOf({ woman: w, girth: g }: Frame): Lump[] {
	const k = 0.55 + 0.45 * g;
	const hip = w ? 1.05 : 1;
	return [
		lump(B.thighL, [-0.09, 0.9, 0.004], [-0.09, 0.53, -0.004], [0.079 * k * hip, 0.05 * k]),
		lump(B.thighL, [-0.1, 0.74, -0.026], null, [0.06 * k * hip, 0.15, 0.058 * k]),
		lump(B.thighL, [-0.088, 0.74, 0.03], null, [0.056 * k, 0.15, 0.05 * k]),
		lump(B.thighL, [-0.073, 0.565, -0.02], null, [0.03 * k, 0.045, 0.034 * k]),
		lump(B.shinL, [-0.092, 0.498, -0.03], null, [0.036, 0.045, 0.026]),
		lump(B.shinL, [-0.092, 0.49, 0], [-0.092, 0.12, 0.012], [0.046 * k, 0.029]),
		lump(B.shinL, [-0.085, 0.36, 0.034], null, [0.042 * k, 0.095, 0.04 * k]),
		lump(B.shinL, [-0.104, 0.375, 0.026], null, [0.036 * k, 0.085, 0.036 * k])
	];
}

/** Heel, instep, ball, outer edge, ankle bones, toes. */
export function footOf(): Lump[] {
	const toe = (x: number, z: number, r: number, long: number) =>
		lump(B.footL, [x, 0.017, z + long], [x - 0.002, 0.012, z], [r, r * 0.92]);
	return [
		lump(B.footL, [-0.092, 0.036, 0.052], null, [0.031, 0.036, 0.032]),
		lump(B.footL, [-0.092, 0.05, 0.03], [-0.094, 0.03, -0.09], [0.032, 0.024], { wide: 1.1 }),
		lump(B.footL, [-0.092, 0.11, 0.016], [-0.09, 0.052, -0.03], [0.032, 0.03]),
		lump(B.footL, [-0.096, 0.026, -0.105], null, [0.045, 0.024, 0.036]),
		lump(B.footL, [-0.112, 0.022, 0.03], [-0.122, 0.018, -0.09], [0.021, 0.019]),
		lump(B.footL, [-0.063, 0.088, 0.012], null, [0.012, 0.014, 0.013]),
		lump(B.footL, [-0.122, 0.078, 0.02], null, [0.012, 0.014, 0.013]),
		...[toe(-0.07, -0.168, 0.0145, 0.045), toe(-0.09, -0.168, 0.0105, 0.04)],
		...[toe(-0.107, -0.16, 0.01, 0.035), toe(-0.122, -0.149, 0.0095, 0.03)],
		toe(-0.136, -0.134, 0.009, 0.025)
	];
}

/** The palm; fingers are tubes of their own. Hanging, it looks to the thigh, thumb to the front. */
export function palmOf(w: boolean): Lump[] {
	const k = w ? 0.9 : 1;
	return [
		lump(B.foreL, [-0.194, 0.98, 0.006], [-0.195, 0.89, 0], [0.0255 * k, 0.0235 * k], {
			flat: 1.2
		}),
		lump(B.handL, [-0.195, 0.885, 0], [-0.196, 0.815, 0], [0.018 * k, 0.0135 * k], { flat: 2.6 }),
		lump(B.handL, [-0.187, 0.85, -0.026], null, [0.0165 * k, 0.034, 0.018 * k]),
		lump(B.handL, [-0.188, 0.85, 0.025], null, [0.014 * k, 0.034, 0.014 * k])
	];
}

/** Skull and face, looking to -z. Eyes, brows and lips get their colour in the shader. */
export function headOf(w: boolean): Lump[] {
	const j = w ? 0.9 : 1;
	const h = (a: Lump['a'], b: Lump['b'] | null, r: Lump['r'], more: Partial<Lump> = {}) =>
		lump(B.head, a, b, r, more);
	const fine = { fine: true };
	const middle = [
		h([0, 1.692, 0.018], null, [0.066, 0.076, 0.086]),
		h([0, 1.702, -0.024], null, [0.052, 0.054, 0.055]),
		h([0, 1.632, -0.03], null, [0.05 * j, 0.058, 0.05]),
		h([0, 1.602, -0.056], null, [0.03 * j, 0.034, 0.03]),
		h([0, 1.569, -0.073], null, [0.017 * j, 0.0135, 0.014]),
		h([-0.026, 1.687, -0.074], [0.026, 1.687, -0.074], w ? [0.0065, 0.0065] : [0.0095, 0.0095]),
		h([0, 1.682, -0.0845], [0, 1.641, -0.1015], [0.0062, 0.0068], fine),
		h([0, 1.634, -0.1045], null, [0.0082, 0.0072, 0.0095], fine),
		h([-0.014, 1.6085, -0.0875], [0.014, 1.6085, -0.0875], [0.0052, 0.0052], fine),
		h([-0.012, 1.5985, -0.086], [0.012, 1.5985, -0.086], [0.0062, 0.0062], fine)
	];
	const sides = [
		h([-0.044 * j, 1.602, -0.012], [-0.02 * j, 1.571, -0.062], [0.0125, 0.012]),
		h([-0.037, 1.644, -0.05], null, [0.02, 0.018, 0.02]),
		h([-0.0098, 1.6305, -0.096], null, [0.0062, 0.0062, 0.008], fine),
		h([-0.031, 1.6675, -0.099], null, [0.0165, 0.0105, 0.0125], { hollow: true }),
		h([-0.0305, 1.6665, -0.0755], null, [0.0125, 0.0112, 0.0118], fine)
	];
	return [...middle, ...both(sides), lump(B.neck, [0, 1.46, 0.024], [0, 1.6, 0.012], NECK(w))];
}
/** One ear, for its own little patch: rim, bowl, lobe. */
export const earOf = (): Lump[] => [
	lump(B.head, [-0.0725, 1.655, 0.014], null, [0.0085, 0.029, 0.0175]),
	lump(B.head, [-0.0725, 1.634, 0.007], null, [0.007, 0.012, 0.01]),
	lump(B.head, [-0.0825, 1.656, 0.009], null, [0.0075, 0.017, 0.0095], { hollow: true })
];
