// A head as swellings: skull, jaw, cheek bones, nose, lips, the lids over the balls of the eyes,
// and the cords of the neck. Measures are the mean of a grown person of 1.76 m; the few numbers of
// a face pull them about, and the shader gives every seed its own proportions on top.
import type { V3 } from '../shape';
import { neckOf, type Sex } from './anatomy';
import { Field, type Lump, soft } from './field';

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
	/** Fullness of the lips. */
	lips?: number;
	old?: boolean;
	child?: boolean;
};

/** Middle of the ball of the eye on the right, its size, and how thick a lid is. */
export const EYE: V3 = [0.0315, 1.6525, -0.0668];
export const BALL = 0.0121;
export const LID = 0.0019;
/** The line between the lips. */
export const MOUTH = 1.591;

/** The edge of the lids over a place across the eye: 0 the inner corner, 1 the outer. */
export function lidLine(t: number, up: boolean, wide = 1): number {
	const line = EYE[1] - 0.0017 + 0.0024 * t;
	if (t <= 0 || t >= 1) return line + (up ? 0.0003 : -0.0003);
	const bow = up
		? 0.0051 * wide * Math.sin(Math.PI * t ** 0.86) ** 0.72
		: -0.0044 * wide * Math.sin(Math.PI * t ** 1.22) ** 0.82;
	return line + bow + (up ? 0.0003 : -0.0003);
}

const skull = (): Lump[] => [
	{ a: [0, 1.6835, 0.0155], r: [0.0752, 0.0805, 0.0905], k: 0.03 },
	{ a: [0, 1.699, -0.031], r: [0.0595, 0.0505, 0.0565], k: 0.035 },
	// The temples are flat, the back of the head bulges low.
	{ a: [0, 1.665, 0.045], r: [0.062, 0.058, 0.062], k: 0.03 }
];
const temple: Lump = { a: [0.0385, 1.6655, -0.027], r: [0.0252, 0.031, 0.0355], k: 0.03 };

function jawOf(f: Face, j: number): Lump[] {
	const { chin = 0, cheek = 0, full = 0 } = f;
	const w = f.sex === 'woman';
	const low = (w ? 1.5615 : 1.5595) - 0.004 * chin;
	const c = w ? 0.955 : 1;
	return [
		{ a: [0, 1.632, -0.03], r: [0.052, 0.05, 0.0505], k: 0.03 },
		{ a: [0, 1.595, -0.0535], r: [0.0325 * j, 0.034, 0.0345], k: 0.026 },
		// Ramus and body of the jaw, and the muscle one bites with.
		{ a: [0.0585, 1.64, 0.004], b: [0.0485 * j, 1.5895, -0.007], r: [0.009, 0.0095], k: 0.024 },
		{
			a: [0.0475 * j, 1.588, -0.009],
			b: [0.0135 * j, 1.5575, -0.0665],
			r: [0.0092, 0.0098],
			k: 0.024
		},
		{ a: [0.0445 * j, 1.605, -0.021], r: [0.0135, 0.027, 0.024], k: 0.024 },
		{ a: [0, low, -0.0765], r: [0.0152 * j, 0.0135, 0.0152 + 0.0015 * chin], k: 0.02 },
		...(w
			? []
			: [{ a: [0.0085, low - 0.001, -0.0775], r: [0.008, 0.009, 0.0135], k: 0.01 } as Lump]),
		// Cheek bone, its arch to the ear, and the fat below it.
		{ a: [0.0435 * c, 1.6365, -0.0525], r: [0.0195, 0.0125, 0.0175 + 0.002 * cheek], k: 0.024 },
		{
			a: [0.0485 * c, 1.6395, -0.042],
			b: [0.0595 * c, 1.643, -0.008],
			r: [0.0085, 0.0075],
			k: 0.026
		},
		{ a: [0.0315 * j, 1.6155, -0.0515], r: [0.0195, 0.0205, 0.0172 + 0.004 * full], k: 0.024 },
		{ a: [0.0265 * j, 1.5785, -0.051], r: [0.016, 0.0165, 0.0165 + 0.003 * full], k: 0.024 },
		{ a: [0.044 * j, 1.622, -0.03], r: [0.0155, 0.022, 0.024], k: 0.026 },
		...(full > 0
			? [{ a: [0, 1.548, -0.036], r: [0.038, 0.008 + 0.011 * full, 0.036], k: 0.03 } as Lump]
			: [])
	];
}

function eyesOf(f: Face): Lump[] {
	const { brow = 0 } = f;
	const w = f.sex === 'woman';
	const [x, y, z] = EYE;
	return [
		// The brow runs up and back to its tail; between them it sinks to the root of the nose.
		{
			a: [0.0095, 1.6735, -0.0805 - 0.001 * brow],
			b: [0.0475, 1.6765, -0.0575],
			r: w ? [0.0066, 0.0066] : [0.0098 + 0.0015 * brow, 0.0084],
			k: 0.022
		},
		{ a: [0, 1.6755, -0.0765], r: [0.0175, 0.0115, 0.0125], k: 0.02 },
		// The hollow under it, deepest beside the nose, and the trough below the lids.
		{ a: [0.0262, 1.6612, -0.094], r: [0.0125, 0.0072, 0.0152], k: 0.018, cut: true },
		{ a: [0.036, 1.661, -0.0935], r: [0.0165, 0.0062, 0.0155], k: 0.016, cut: true },
		{ a: [0.0205, 1.6475, -0.0945], r: [0.0085, 0.0095, 0.0135], k: 0.012, cut: true },
		// The lids over the ball.
		{ a: [x, y, z], r: [BALL + LID, BALL + LID, BALL + LID], k: 0.0055 }
	];
}

function noseOf(f: Face): Lump[] {
	const { nose = 0, wings = 0 } = f;
	const w = f.sex === 'woman';
	const tip = -0.1038 - 0.0022 * nose + (w ? 0.0015 : 0);
	const wide = (w ? 0.86 : 1) * (1 + 0.1 * wings);
	return [
		{ a: [0, 1.668, -0.0735], b: [0, 1.625, -0.0835], r: [0.0086, 0.0125 * wide], k: 0.014 },
		{
			a: [0, 1.664, -0.0805],
			b: [0, 1.645, -0.0895 - 0.0016 * nose],
			r: [0.0058, 0.0062],
			k: 0.01
		},
		{ a: [0, 1.645, -0.0895 - 0.0016 * nose], b: [0, 1.6275, tip], r: [0.0062, 0.0066], k: 0.008 },
		// Two round ends of gristle make the tip.
		{ a: [0.0032 * wide, 1.6252, tip - 0.0012], r: [0.0066, 0.0064, 0.0074], k: 0.006 },
		{ a: [0.0122 * wide, 1.6205, -0.0925], r: [0.0052, 0.0066, 0.0088], k: 0.0065 },
		{ a: [0, 1.6175, -0.0975], b: [0, 1.6145, -0.0905], r: [0.0032, 0.0042], k: 0.006 },
		// Nostrils, seen from below.
		{ a: [0.0064 * wide, 1.6145, -0.0985], r: [0.0036, 0.0042, 0.0062], k: 0.003, cut: true }
	];
}

function lipsOf(f: Face): Lump[] {
	const { lips = 0 } = f;
	const w = f.sex === 'woman';
	const fat = 1 + 0.16 * lips + (w ? 0.06 : 0);
	const m = MOUTH;
	return [
		{ a: [0, 1.6025, -0.0715], r: [0.0275, 0.0175, 0.0185], k: 0.022 },
		// Upper lip: two arcs from the middle to the corners, with a drop between them.
		{
			a: [0.0035, m + 0.0045, -0.0888 - 0.001 * lips],
			b: [0.0235, m + 0.0008, -0.0752],
			r: [0.0052 * fat, 0.0021],
			k: 0.009
		},
		{ a: [0, m + 0.0028, -0.0912], r: [0.0052, 0.0036, 0.0036], k: 0.006 },
		// Lower lip: two cushions.
		{
			a: [0.0055, m - 0.0058, -0.0868 - 0.001 * lips],
			r: [0.0118, 0.0058 * fat, 0.0066],
			k: 0.009
		},
		{
			a: [0.0105, m - 0.0052, -0.0838],
			b: [0.0235, m - 0.0008, -0.0745],
			r: [0.0042 * fat, 0.0018],
			k: 0.009
		},
		// The line they meet in, and the corners it ends in.
		{
			a: [0, m, -0.0962],
			b: [0.0245, m + 0.0002, -0.0805],
			r: [0.002, 0.0015],
			k: 0.004,
			cut: true
		},
		{ a: [0, 1.5748, -0.0945], r: [0.0165, 0.0042, 0.0068], k: 0.01, cut: true }
	];
}

/** Cords and gristle of the throat; below the collar they sink into it. */
const throatOf = (f: Face): Lump[] => [
	{ a: [0.053, 1.605, 0.027], b: [0.015, 1.462, -0.0215], r: [0.0095, 0.007], k: 0.018 },
	...(f.sex === 'man' && !f.child
		? [{ a: [0, 1.508, -0.0385], r: [0.0085, 0.0115, 0.0095], k: 0.012 } as Lump]
		: [])
];

/** Skull and face, looking to -z. The first three swellings are the skull that hair grows on. */
export function headOf(f: Face): Lump[] {
	const j = (f.sex === 'woman' ? 0.79 : 0.91) * (1 + 0.06 * (f.jaw ?? 0));
	const [, neck] = neckOf(f.sex);
	const thin = f.child ? 0.76 : f.sex === 'man' ? 0.89 : 0.82;
	return [
		...skull(),
		temple,
		{ ...neck!, r: neck!.r.map((r, i) => r * (i ? thin * 0.97 : 1)) },
		...throatOf(f),
		...jawOf(f, j),
		...eyesOf(f),
		...noseOf(f),
		...lipsOf(f)
	];
}

const bell = (v: number, wide: number) => Math.exp(-(v * v) / (wide * wide));
/** Lines finer than a swelling: metres the skin stands out (or lies in, below 0) near a point. */
function lines(f: Face, x: number, y: number, z: number): number {
	const u = Math.abs(x);
	if (z > -0.03 || y > 1.72) return 0;
	const age = f.old ? 1 : f.child ? 0 : 0.3;
	const plump = f.full ?? 0;
	// The groove from the wing of the nose past the corner of the mouth.
	const t = Math.min(Math.max((1.622 - y) / 0.031, 0), 1);
	const off = u - (0.0195 + 0.0125 * t + 0.003 * Math.sin(Math.PI * t));
	const along = Math.sin(Math.PI * Math.min(Math.max((1.626 - y) / 0.045, 0), 1)) ** 0.7;
	let d = -0.0009 * (0.25 + 1.5 * age + 0.5 * plump) * bell(off, 0.0034) * along;
	d += 0.0011 * (0.2 + age) * bell(off - 0.0075, 0.0065) * along;
	// The two ridges under the nose and the channel between them.
	const lip = bell(y - 1.6065, 0.0055);
	d += lip * (0.0009 * bell(u - 0.0062, 0.0022) - 0.0011 * bell(u, 0.003));
	// The fold over the lid.
	const at = (u - 0.0168) / 0.0294;
	if (at > -0.05 && at < 1.15) {
		const fold = lidLine(Math.min(Math.max(at, 0.001), 0.999), true) + 0.0036;
		d -= 0.0008 * soft(-0.05, 0.25, at) * soft(1.15, 0.8, at) * bell(y - fold, 0.0013);
	}
	// Bags under old eyes, and lines on the brow.
	if (f.old) {
		const bag = 1.6405 + 0.12 * (u - 0.031) ** 2 * 60;
		d +=
			bell(u - 0.0315, 0.0125) *
			(0.0014 * bell(y - bag, 0.0035) - 0.0014 * bell(y - bag + 0.0062, 0.0022));
		for (const at of [1.6885, 1.6965, 1.7055])
			d -= 0.0005 * bell(y - at - 3 * u * u, 0.0012) * bell(u, 0.034);
	}
	return d;
}

/** The field of a head with its fine lines; `at` says how far a point is from the skin. */
export class HeadField extends Field {
	constructor(
		private readonly face: Face,
		more: readonly Lump[] = []
	) {
		super([...more, ...headOf(face)]);
	}
	override at(x: number, y: number, z: number): number {
		const d = super.at(x, y, z);
		return d > 0.012 || d < -0.012 ? d : d - lines(this.face, x, y, z);
	}
}
