// Hats, caps, knitted hats and hoods on the measured skull. Each is a loft whose rim runs round the
// head at a height of its own, turned in at its edge so that nobody looks through it, with only as
// much hair under it as shows. look/hats.glsl.ts paints seams, stitches, straw and ribbons.
import type { Fine } from '../models/paint';
import { HAT, MARKS, PAINT } from '../models/paint';
import { type Ring, Shape, unit, type V3 } from '../models/shape';
import type { PeopleFile } from './file';
import { measuredHairOf } from './hair';
import { hangs, mix, soft } from './hair-grow';
import { hairUnder, toward, type Under } from './hat-hair';
import { type Skull, skullOf } from './hair-scalp';

export type HatKind = 'cap' | 'beanie' | 'sunhat' | 'hood';
type Model = {
	/** The height of its rim: at the forehead, over the ear, at the nape. */
	rim: readonly [front: number, side: number, back: number];
	/** Metres it stands off the scalp: `t` from the rim, 0, to the crown, 1. */
	off: (t: number, round: number) => number;
	mark: number;
	hair: Under;
	extra?: (s: Shape, rim: (round: number) => V3, fine: Fine) => void;
};

const bell = (v: number, wide: number) => Math.exp(-((v / wide) ** 2));

/** Folds of soft cloth: they start at the rim and lose themselves on the way up. */
const slack = (t: number, round: number, much: number) =>
	much *
	soft(0.25, 0.6, t) *
	soft(1.02, 0.8, t) *
	(Math.sin(round * 5 + 3 * t) * 0.6 + Math.sin(round * 9 - 7 * t + 2) * 0.4);

const HATS: Record<HatKind, readonly Model[]> = {
	cap: [
		// A cap of six panels: high in front, close at the back.
		{
			rim: [1.717, 1.702, 1.664],
			off: (t, round) =>
				0.007 +
				(0.009 + 0.014 * soft(1.5, 0.3, Math.abs(round))) *
					Math.sin(Math.PI * Math.min(t * 1.15 + 0.06, 1) * 0.62),
			mark: HAT.panels,
			hair: 'short',
			extra: (s, rim, fine) => visor(s, rim, fine, 0.072, 1.02, HAT.peak)
		},
		// The flat cap of older men: low, broad, drawn forward over its short peak.
		{
			rim: [1.711, 1.7, 1.672],
			off: (t, round) =>
				0.005 +
				0.019 * soft(0, 0.22, t) * soft(0.8, 0.2, t) * soft(0.4, 1.3, Math.abs(round)) +
				// In front it is sewn down on its peak.
				0.026 * soft(0, 0.035, t) * soft(0.85, 0, t) * soft(1.2, 0.3, Math.abs(round)),
			mark: HAT.tweed,
			hair: 'short',
			extra: (s, rim, fine) => visor(s, rim, fine, 0.034, 0.86, HAT.tweed)
		}
	],
	beanie: (['short', 'long'] as const).flatMap((hair) => [
		// With a turned-up brim, and one that hangs loose at the back.
		{
			rim: [1.712, 1.672, 1.626] as const,
			off: (t, round) =>
				0.0035 +
				0.0065 * soft(0, 0.06, t) * soft(0.33, 0.25, t) +
				0.002 * soft(0.25, 0.33, t) +
				0.012 * soft(0.3, 0.85, t) +
				slack(t, round, 0.002),
			mark: HAT.knit,
			hair
		},
		{
			rim: [1.718, 1.676, 1.622] as const,
			off: (t, round) =>
				0.005 +
				0.011 * soft(0, 0.6, t) +
				0.024 * soft(0.2, 0.55, t) * soft(1, 0.7, t) * soft(0.9, 2.6, Math.abs(round)) +
				slack(t, round, 0.0035),
			mark: HAT.knit,
			hair
		}
	]),
	sunhat: [
		{
			rim: [1.722, 1.712, 1.694],
			off: (t) =>
				0.007 +
				0.017 * Math.sin(Math.PI * Math.min(t * 1.25, 1) * 0.75) +
				0.006 * bell(t - 0.55, 0.2),
			mark: HAT.straw,
			hair: 'long',
			extra: (s, rim, fine) => brim(s, rim, fine)
		}
	],
	hood: []
};
/** How many ways of each there are, and which of them men and women choose from. */
export const HAT_STYLES = { cap: 2, beanie: 4, sunhat: 1, hood: 2 } as const;

/** Two sides of one sheet and, unless it is seen from afar, the edge between them, over a grid. */
function sheet(
	s: Shape,
	at: (u: number, v: number) => V3,
	[across, out]: readonly [number, number],
	thick: number,
	closed = false
): void {
	const point = (i: number, r: number, k: number): V3 => {
		const [x, y, z] = at(i / across, r / out);
		return [x, y + (k * thick) / 2, z];
	};
	const e = 0.01;
	const normal = (i: number, r: number, k: number): V3 => {
		const [u, v] = [i / across, r / out];
		const [a, b, c, d] = [at(u - e, v), at(u + e, v), at(u, v - e), at(u, v + e)];
		const [p, q] = [
			[b[0] - a[0], b[1] - a[1], b[2] - a[2]],
			[d[0] - c[0], d[1] - c[1], d[2] - c[2]]
		] as const;
		const n = unit([
			p[1]! * q[2]! - p[2]! * q[1]!,
			p[2]! * q[0]! - p[0]! * q[2]!,
			p[0]! * q[1]! - p[1]! * q[0]!
		]);
		const up = n[1] * k < 0 ? -1 : 1;
		return [n[0] * up, n[1] * up, n[2] * up];
	};
	const put = (i: number, r: number, k: number, n = normal(i, r, k)) => {
		const p = point(i, r, k);
		s.corners.push({ p, n, paint: s.paint, mark: s.mark, hold: s.hold, shade: k > 0 ? 1 : 0.72 });
	};
	for (const k of [1, -1])
		for (let r = 0; r < out; r++)
			for (let i = 0; i < across; i++) {
				const four = [
					[i, r],
					[i, r + 1],
					[i + 1, r + 1],
					[i + 1, r]
				] as const;
				const order = k > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
				for (const o of order) put(...four[o]!, k);
			}
	if (closed && across < 9) return;
	for (let i = 0; i < across; i++) {
		const mid = at((i + 0.5) / across, 1);
		const n = unit([mid[0], 0, closed ? mid[2] : mid[2] * 0.6 - 0.04]);
		for (const [j, k] of [
			[i, 1],
			[i, -1],
			[i + 1, -1],
			[i, 1],
			[i + 1, -1],
			[i + 1, 1]
		] as const)
			put(j, out, k, n);
	}
}

/** A peak: it grows out of the rim, bends down to both sides and ends in a bow. */
function visor(
	s: Shape,
	rim: (round: number) => V3,
	fine: Fine,
	long: number,
	wide: number,
	mark: number
): void {
	const at = (u: number, v: number): V3 => {
		const side = 1 - 2 * u;
		const [x, y, z] = rim(side * wide);
		const out = long * v * Math.max(1 - Math.abs(side) ** 2.4, 0) ** 0.72;
		// Bent like a roof tile over the brow, a little steeper the further out.
		const bow = 0.022 * side * side * v;
		return [x * (1 - 0.03 * v), y + 0.002 - 0.36 * out - 1.2 * out * out - bow, z + 0.004 - out];
	};
	const own = s.mark;
	s.marked(mark / MARKS);
	sheet(s, at, fine === 'closest' ? [18, 4] : fine ? [10, 2] : [4, 1], 0.0032);
	s.marked(own);
}

/** A brim all round, wider in front and at the back, that waves a little and hangs. */
function brim(s: Shape, rim: (round: number) => V3, fine: Fine): void {
	const at = (u: number, v: number): V3 => {
		const a = Math.PI * (1 - 2 * u);
		const [x, y, z] = rim(a);
		const far = 0.078 + 0.012 * Math.cos(a * 2);
		const [dx, dz] = [Math.sin(a), -Math.cos(a)];
		const wave = 0.007 * Math.sin(a * 2 + 0.8) + 0.004 * Math.sin(a * 3 + 2);
		return [x + dx * far * v, y + 0.004 - 0.016 * v - 0.014 * v * v + wave * v, z + dz * far * v];
	};
	sheet(s, at, fine === 'closest' ? [32, 3] : fine ? [16, 1] : [8, 1], 0.0024, true);
}

const SIZE = (fine: Fine): readonly [sides: number, rows: number] =>
	fine === 'closest' ? [32, 9] : fine ? [16, 4] : [8, 3];

/** The height of a rim round the head, smooth from the forehead over the ears to the nape. */
const heightOf = ([front, side, back]: Model['rim'], round: number) => {
	const c = Math.cos(round);
	return c > 0 ? mix(side, front, c ** 1.4) : mix(side, back, (-c) ** 1.2);
};

/** Where the scalp has a height, at one side of the head. */
function upAt(skull: Skull, round: number, y: number): number {
	let [low, high] = [-0.9, 1.4];
	for (let i = 0; i < 18; i++) {
		const middle = (low + high) / 2;
		if (skull.over(toward(round, middle))[1] < y) low = middle;
		else high = middle;
	}
	return (low + high) / 2;
}

function crown(s: Shape, model: Model, skull: Skull, fine: Fine): (round: number) => V3 {
	const [sides, rows] = SIZE(fine);
	// The middle of a flat side lies deeper than its corners: fewer sides stand further off.
	const flat = fine === 'closest' ? 0 : fine ? 0.0015 : 0.007;
	// The rim is looked for once for each direction, not once for each ring.
	const found = new Map<number, number>();
	const rimAt = (round: number): number => {
		const had = found.get(round) ?? upAt(skull, round, heightOf(model.rim, round));
		found.set(round, had);
		return had;
	};
	const place = (round: number, t: number, less = 0): V3 => {
		const first = rimAt(round);
		// Rows lie closer at the rim, where a brim is turned up.
		const up = mix(first, Math.PI / 2, t * (0.75 + 0.25 * t));
		return skull.over(toward(round, up), model.off(t, round) - less + flat * soft(0, 0.15, t));
	};
	const rounds = Array.from({ length: sides }, (_, i) => Math.PI * (1 - (i / sides) * 2));
	const rings: Ring[] = [
		{ points: rounds.map((r) => place(r, 0.05, 0.006)), shade: 0.25 },
		{ points: rounds.map((r) => place(r, 0, 0.002)), shade: 0.6 }
	];
	// Nobody looks up into it from across a street.
	if (!fine) rings.length = 0;
	for (let k = 0; k <= rows; k++) {
		const t = k / rows;
		// The last ring closes in one point.
		rings.push({
			points: rounds.map((r) =>
				k === rows ? skull.over([0, 1, 0], model.off(1, 0) + flat / 2) : place(r, k ? t : 0.012)
			)
		});
	}
	s.loft(rings);
	return (round) => place(round, 0.01);
}

/** A hood in the colour of the coat: it frames the face from over the forehead to below the chin. */
function hood(s: Shape, fine: Fine): void {
	const [across, back] = fine === 'closest' ? [30, 11] : fine ? [16, 6] : [8, 3];
	const at = (i: number, k: number, less = 0): V3 => {
		const a = (0.5 - i / across) * 2 * 2.86;
		const t = Math.max(k, 0) / back;
		// From the edge over the forehead straight back, then round behind the head.
		const turn = (t * Math.PI) / 2;
		const [c, d] = [Math.cos(a), Math.sin(a)];
		const own = Math.cos(turn) ** 0.42;
		const fold =
			0.0035 * Math.sin(a * 4 + t * 5) * soft(0, 0.3, t) + 0.002 * Math.sin(a * 9 - t * 9);
		// It touches the cheeks, falls to the sides of the neck and closes under the chin.
		const wide = 0.094 + 0.008 * soft(0, 0.4, t) + fold - less;
		const low = c < 0 ? mix(0.19, 0.17, t) : 0.123;
		const lean = 0.016 * bell(Math.abs(a) - 1.4, 0.7) - 0.012 * soft(2.1, 2.7, Math.abs(a));
		const z = mix(-0.062, 0.012, soft(0, 0.4, t)) + 0.13 * Math.sin(turn) ** 1.5 + lean * (1 - t);
		return [
			d * wide * own * (1 - 0.1 * soft(-0.2, -0.8, c)),
			1.665 + c * (low + fold - less) * mix(own, 1, c < 0 ? 0.55 : 0),
			z
		];
	};
	const rows = [
		...Array.from({ length: 2 }, (_, j) => ({
			k: j ? 0 : 1,
			less: j ? 0.003 : 0.007,
			shade: j ? 0.6 : 0.3
		})),
		...Array.from({ length: back + 1 }, (_, k) => ({ k: k || 0.12, less: 0, shade: 1 }))
	];
	const rings: Ring[] = rows.map(({ k, less, shade }) => {
		const points = Array.from({ length: across + 1 }, (_, i) => at(i, k, less));
		return { points, shade, holds: points.map(hangs) };
	});
	s.loft(rings, false);
}

/** A hood presses hair to the head, and down beside the cheeks, where it is at its narrowest. */
function pressed([x, y, z]: V3): V3 {
	const cheeks = mix(0.063, 0.07, soft(1.53, 1.56, y));
	const [wide, high] = [mix(cheeks, 0.094, soft(1.57, 1.66, y)), 0.123];
	const up = Math.max(y - 1.665, 0);
	const off = Math.sqrt((x / wide) ** 2 + (up / high) ** 2);
	const less = Math.min(0.9 / Math.max(off, 1e-6), 1);
	return [x * less, y - up * (1 - less), z];
}

/** Of a whole head of hair what one sees in the opening of a hood. */
function framed(hair: Shape): Shape['corners'] {
	const out: Shape['corners'] = [];
	for (let i = 0; i < hair.corners.length; i += 3) {
		const three = hair.corners.slice(i, i + 3);
		if (three.every(({ p }) => p[2] < 0.012 && Math.abs(p[0]) < 0.086 && p[1] < 1.77))
			out.push(...three.map((corner) => ({ ...corner, p: pressed(corner.p) })));
	}
	return out;
}

export function measuredHatOf(file: PeopleFile, kind: HatKind, fine: Fine, style = 0): Shape {
	const s = new Shape().with(PAINT.hair);
	const skull = skullOf(file);
	if (kind === 'hood') {
		if (fine) s.corners.push(...framed(measuredHairOf(file, style % 2 ? 'bob' : 'crop', fine)));
		hood(s.with(PAINT.top), fine);
		return s;
	}
	const models = HATS[kind];
	const model = models[style % models.length]!;
	const ends = (round: number) => upAt(skull, round, heightOf(model.rim, round));
	hairUnder(s, skull, ends, model.hair, fine);
	s.with(PAINT.accent, [2, 0, 0]).marked(model.mark / MARKS);
	const rim = crown(s, model, skull, fine);
	model.extra?.(s, rim, fine);
	return s;
}
