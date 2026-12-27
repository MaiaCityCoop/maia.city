// How the skin of a head is laid out: rings from the collar to the crown whose points follow what
// is there: close together around eyes, nose and mouth, two of them along the edges of the lids,
// two along the line between the lips, one under the chin, and few where hair hides them.
import type { V3 } from '../shape';
import { lidLine, MOUTH } from './face';
import { type Field, soft } from './field';

/** Metres from its middle, and height, of where a ray is aimed. */
type Aim = readonly [far: number, high: number];
/** What a ring is for: the edges of the lids, the crease over them, the lips. */
export type Tag = 'low' | 'up' | 'crease' | 'under' | 'lower' | 'upper';
type Row = {
	/** Height and depth of the point its rays start from. */
	from: readonly [y: number, z: number];
	front: Aim;
	side: Aim;
	back: Aim;
	tag?: Tag;
	/** Degrees from the front up to which it keeps its height. */
	level: number;
	/** 0 is drawn at every distance, 1 from a few steps on, 2 only before the eye. */
	fine: 0 | 1 | 2;
};

const neck = (y: number, z: number, fine: Row['fine']): Row => ({
	...{ from: [y, z], front: [0.05, y], side: [0.05, y], back: [0.05, y], level: 0, fine }
});
const m = MOUTH;
const row = (
	from: Row['from'],
	front: Aim,
	side: Aim,
	back: Aim,
	fine: Row['fine'],
	level = 36,
	tag?: Tag
): Row => ({ from, front, side, back, fine, level, ...(tag && { tag }) });

export const ROWS: readonly Row[] = [
	neck(1.375, 0.018, 0),
	neck(1.41, 0.018, 2),
	neck(1.44, 0.017, 2),
	neck(1.47, 0.015, 0),
	neck(1.498, 0.012, 2),
	neck(1.52, 0.009, 1),
	// Under the chin, along the jaw.
	row([1.565, -0.008], [0.034, 1.5325], [0.054, 1.5365], [0.07, 1.533], 0, 0),
	row([1.572, -0.008], [0.052, 1.5375], [0.055, 1.549], [0.072, 1.546], 2, 0),
	row([1.58, -0.008], [0.068, 1.5445], [0.056, 1.5615], [0.074, 1.558], 0, 0),
	row([1.584, -0.006], [0.08, 1.5525], [0.058, 1.5735], [0.077, 1.569], 2, 0),
	row([1.588, -0.004], [0.088, 1.5605], [0.06, 1.584], [0.08, 1.58], 0, 5),
	row([1.592, -0.002], [0.087, 1.569], [0.063, 1.593], [0.084, 1.59], 2, 10),
	row([1.597, 0], [0.087, 1.5758], [0.065, 1.6005], [0.088, 1.598], 1, 20),
	row([1.602, 0], [0.09, m - 0.0095], [0.066, 1.6065], [0.092, 1.606], 0, 25, 'lower'),
	row([1.606, 0], [0.092, m - 0.005], [0.067, 1.6115], [0.095, 1.613], 2, 25, 'lower'),
	row([1.61, 0], [0.09, m - 0.0008], [0.068, 1.616], [0.097, 1.62], 1, 25, 'lower'),
	row([1.614, 0], [0.09, m + 0.0008], [0.0685, 1.6195], [0.099, 1.626], 0, 25, 'upper'),
	row([1.619, 0], [0.093, m + 0.0048], [0.069, 1.623], [0.1, 1.632], 2, 25, 'upper'),
	row([1.624, 0], [0.093, m + 0.0092], [0.069, 1.6265], [0.101, 1.638], 1, 25, 'upper'),
	row([1.63, 0], [0.091, 1.607], [0.069, 1.63], [0.102, 1.643], 2, 30),
	row([1.636, 0], [0.094, 1.6132], [0.069, 1.633], [0.103, 1.647], 0, 30),
	row([1.641, 0], [0.1, 1.6172], [0.069, 1.636], [0.104, 1.651], 2, 30),
	row([1.644, 0], [0.108, 1.6225], [0.069, 1.6385], [0.104, 1.654], 2, 30),
	row([1.647, 0], [0.108, 1.628], [0.069, 1.6415], [0.105, 1.657], 0, 30),
	row([1.649, 0], [0.101, 1.6345], [0.0695, 1.6445], [0.105, 1.66], 2, 34),
	row([1.651, 0], [0.097, 1.6415], [0.07, 1.648], [0.1055, 1.663], 1, 38, 'under'),
	row([1.6525, 0], [0.093, 1.648], [0.0705, 1.6505], [0.106, 1.6655], 2, 40, 'low'),
	row([1.654, 0], [0.091, 1.656], [0.071, 1.653], [0.106, 1.668], 2, 40, 'up'),
	row([1.655, 0], [0.089, 1.6612], [0.0715, 1.6565], [0.106, 1.671], 1, 40, 'crease'),
	row([1.656, 0], [0.088, 1.6668], [0.072, 1.6605], [0.106, 1.675], 0, 42),
	row([1.657, 0.001], [0.0915, 1.6728], [0.073, 1.6665], [0.106, 1.68], 2, 42),
	row([1.658, 0.003], [0.0945, 1.68], [0.0745, 1.675], [0.106, 1.687], 2, 42),
	row([1.66, 0.006], [0.0965, 1.693], [0.0755, 1.689], [0.104, 1.698], 0, 42),
	row([1.662, 0.009], [0.0965, 1.7095], [0.075, 1.706], [0.099, 1.711], 1, 42),
	row([1.664, 0.012], [0.091, 1.727], [0.07, 1.7235], [0.089, 1.726], 0, 42),
	row([1.666, 0.014], [0.076, 1.744], [0.057, 1.741], [0.071, 1.7425], 1, 42),
	row([1.668, 0.015], [0.05, 1.7575], [0.038, 1.756], [0.046, 1.7565], 0, 42)
];
export const CROWN: V3 = [0, 1.7645, 0.0155];

const RAD = Math.PI / 180;
/** Degrees from the front at which the corners of the eye lie. */
export const CORNERS_AT = [13.1, 37.3] as const;
const [IN, OUT] = CORNERS_AT;
const inEye = [0.112, 0.25, 0.38, 0.5, 0.62, 0.75, 0.885].map((t) => IN + (OUT - IN) * t);
/** Degrees of the points of a ring on the right, the middle of the face and of the nape left out. */
const SIDES = {
	closest: [3, 6, 8.7, 10.9, IN, ...inEye, OUT, 43, 50, 59, 70, 83, 97, 113, 132, 156],
	fine: [6, 11.5, 18, 26, 34, 46, 66, 92, 130],
	plain: [14, 32, 62, 104]
} as const;
/** Neck, forehead and crown are smooth: their rings keep only these of the many points. */
const FEW: ReadonlySet<number> = new Set([
	...[0, 6, IN, inEye[2]!, inEye[5]!, 43, 59, 70, 83, 97, 113, 132, 156, 180]
]);
const isSmooth = (r: Row) => r.front[1] < 1.51 || r.front[1] > 1.69;
export type Grade = keyof typeof SIDES;
const LEVELS: Record<Grade, number> = { closest: 2, fine: 1, plain: 0 };

/** Lips close in on the corners of the mouth, and part again in the cheek. */
function lipHigh(y: number, x: number): number {
	const t = Math.min(x / 0.0262, 2.2);
	const near = t < 1 ? 0.14 + 0.86 * (1 - t ** 2.6) : 0.14 + 0.5 * soft(1, 2.2, t);
	const smile = 0.0009 * soft(0.5, 1, t) - 0.0006 * soft(0.1, 0.5, t) * (1 - soft(0.5, 1, t));
	const bow = y > MOUTH + 0.007 ? -0.0011 * Math.max(1 - x / 0.0045, 0) : 0;
	return MOUTH + (y - MOUTH) * near + smile + bow;
}

/** `few` are the points a smooth ring keeps, by their place in it. */
export type Laid = { tag?: Tag; points: V3[]; degrees: number[]; few?: number[] };

/** Rings of the whole head, both halves alike, each starting at the nape as every ring does. */
export function laid(field: Field, grade: Grade, wide: number): Laid[] {
	const half = [0, ...SIDES[grade], 180];
	const rows = ROWS.filter((r) => r.fine <= LEVELS[grade]);
	return rows.map((r): Laid => {
		const guess = { far: 0 };
		const right = half.map((deg) => pointOf(field, r, deg, wide, guess));
		const back = [...right].reverse();
		const left = right.slice(1, -1).map(([x, y, z]): V3 => [-x, y, z]);
		const degrees = [...[...half].reverse(), ...half.slice(1, -1).map((d) => -d)];
		const few = degrees.flatMap((d, i) => (FEW.has(Math.abs(d)) ? [i] : []));
		return {
			...(r.tag && { tag: r.tag }),
			...(grade === 'closest' && isSmooth(r) && { few }),
			points: [...back, ...left],
			degrees
		};
	});
}

/** `guess` is how far the skin was for the neighbour: rays that start there are soon done. */
function pointOf(field: Field, r: Row, deg: number, wide: number, guess: { far: number }): V3 {
	const a = deg * RAD;
	const t = r.level ? soft(r.level, 90, deg) : soft(0, 90, deg);
	const b = soft(90, 180, deg);
	const mix = (k: 0 | 1) => {
		const ahead = r.front[k] + (r.side[k] - r.front[k]) * t;
		return ahead + (r.back[k] - ahead) * b;
	};
	const [far, high] = [mix(0), mix(1)];
	const [y0, z0] = r.from;
	const from: V3 = [0, y0, z0];
	const [s, c] = [Math.sin(a), -Math.cos(a)];
	const shoot = (y: number): V3 => {
		const rise = (y - y0) / far;
		const long = Math.hypot(1, rise);
		const way: V3 = [s / long, rise / long, c / long];
		const most = y0 < 1.5 ? 0.116 : 0.2;
		const d = field.reach(from, way, most, guess.far * 0.88);
		guess.far = d;
		return [way[0] * d, y0 + way[1] * d, z0 + way[2] * d];
	};
	let p = shoot(high);
	const wants = followed(r, deg, wide);
	if (!wants) return p;
	// The ray meets the skin a little higher or lower than it was aimed, so it is aimed again.
	let aim = high;
	for (let i = 0; i < 4; i++) {
		const off = wants(p) - p[1];
		if (Math.abs(off) < 5e-5) break;
		aim += off * 0.9;
		p = shoot(aim);
	}
	return p;
}

/** The height a point should have that follows a lid or a lip, by where it is. */
function followed(r: Row, deg: number, wide: number): ((p: V3) => number) | null {
	if (r.tag === 'lower' || r.tag === 'upper')
		return deg < 34 ? (p) => between(lipHigh(r.front[1], p[0]), p[1], soft(24, 34, deg)) : null;
	if (!r.tag || deg > 60) return null;
	const t = (deg - IN) / (OUT - IN);
	const lost = soft(40, 60, deg);
	const inside = soft(-0.25, 0.2, t) * soft(1.3, 0.85, t);
	const line = {
		low: () => lidLine(t, false, wide),
		up: () => lidLine(t, true, wide),
		crease: () => lidLine(t, true, wide) + 0.0024 + 0.0021 * inside,
		under: () => lidLine(t, false, wide) - 0.0032 - 0.0022 * inside
	}[r.tag];
	return (p) => between(line(), p[1], lost);
}
const between = (a: number, b: number, t: number) => a + (b - a) * t;
