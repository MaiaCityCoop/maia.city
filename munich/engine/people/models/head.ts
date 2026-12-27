// Heads and what is on them. The skull is one set of rings; hair, caps and hoods are shells a
// finger's breadth outside it, cut off along a hairline. Eyes, brows and mouth are painted by the
// shader, which knows where on the head it is.
import { B } from '../motion/bones';
import { between, clamp } from '../random';
import { PAINT } from './body';
import { type Hold, oval, type Ring, Shape, type V3 } from './shape';

/** y, half width, half depth, middle of the depth. */
const SKULL: readonly (readonly [number, number, number, number])[] = [
	[1.44, 0.062, 0.062, 0.014],
	[1.49, 0.055, 0.057, 0.014],
	[1.525, 0.055, 0.062, 0.008],
	[1.546, 0.05, 0.077, -0.012],
	[1.572, 0.058, 0.09, -0.011],
	[1.6, 0.065, 0.096, -0.007],
	[1.632, 0.071, 0.099, -0.002],
	[1.665, 0.075, 0.101, 0.002],
	[1.7, 0.076, 0.101, 0.005],
	[1.73, 0.07, 0.092, 0.007],
	[1.752, 0.055, 0.073, 0.008],
	[1.766, 0.03, 0.04, 0.008],
	[1.77, 0.0, 0.0, 0.008]
];
const FACE: Hold = [B.head, 0, 0];
const neck = (y: number): Hold => [B.chest, B.head, clamp((y - 1.45) / 0.07, 0, 1)];

function skullAt(y: number): [number, number, number] {
	for (let i = 1; i < SKULL.length; i++) {
		const [a, b] = [SKULL[i - 1]!, SKULL[i]!];
		if (y > b[0]) continue;
		const t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
		return [between(a[1], b[1], t), between(a[2], b[2], t), between(a[3], b[3], t)];
	}
	return [0, 0, 0.008];
}

export function headOf(fine: boolean): Shape {
	const s = new Shape().with(PAINT.skin);
	const list = fine ? SKULL : SKULL.filter((_, i) => [0, 3, 5, 8, 10, 12].includes(i));
	s.loft(
		list.map(([y, rx, rz, z]) => ({
			points: oval([0, y, z], rx, rz, fine ? 14 : 7, 2.15),
			hold: neck(y)
		}))
	);
	if (!fine) return s;
	s.with(PAINT.skin, FACE);
	// A nose is a ridge from between the eyes to its tip and back under.
	const [top, tip, base]: V3[] = [
		[0, 1.662, -0.099],
		[0, 1.622, -0.124],
		[0, 1.612, -0.1]
	];
	for (const x of [0.016, -0.016]) {
		const wing: V3 = [x, 1.616, -0.098];
		if (x > 0) s.face(top!, tip!, wing).face(wing, tip!, base!);
		else s.face(top!, wing, tip!).face(wing, base!, tip!);
	}
	for (const side of [1, -1]) s.join(ear(), [side * 0.077, 1.642, 0.012], side * 0.25);
	return s;
}

function ear(): Shape {
	const s = new Shape().with(PAINT.skin, FACE);
	const row = (y: number, r: number, w: number): Ring => ({
		points: oval([0, y, y * 0.25], w, r, 5, 2)
	});
	return s.loft([
		row(-0.03, 0.004, 0.004),
		row(-0.012, 0.012, 0.009),
		row(0.014, 0.018, 0.01),
		row(0.032, 0.004, 0.004)
	]);
}

export type Hair =
	| 'short'
	| 'long'
	| 'bun'
	| 'fringe'
	| 'beanie'
	| 'cap'
	| 'bald'
	| 'hood'
	| 'sunhat';

/** How low a shell reaches at an angle: 0 is the back of the head, 1 the forehead. */
type Line = (front: number) => number;
const LINES: Record<'short' | 'long' | 'fringe' | 'beanie' | 'cap' | 'hood', Line> = {
	short: (f) =>
		f < 0.45
			? between(1.545, 1.6, f / 0.45)
			: f < 0.62
				? 1.635
				: between(1.69, 1.722, (f - 0.62) / 0.38),
	long: (f) =>
		f < 0.55
			? 1.4
			: f < 0.68
				? between(1.44, 1.66, (f - 0.55) / 0.13)
				: between(1.69, 1.725, (f - 0.68) / 0.32),
	fringe: (f) => (f < 0.5 ? 1.5 : f < 0.66 ? between(1.52, 1.64, (f - 0.5) / 0.16) : 1.69),
	beanie: (f) => between(1.622, 1.69, f),
	cap: (f) => between(1.65, 1.696, f),
	hood: (f) => (f < 0.6 ? 1.46 : between(1.5, 1.7, (f - 0.6) / 0.4))
};

/** The mark of the lowest ring of hair, caps and hoods; hair frays from there. */
export const HEM = 0.6;

function shell(s: Shape, line: Line, thick: number, fine: boolean, full = 0): void {
	const sides = fine ? 18 : 9;
	const rows = fine ? 7 : 4;
	const rings: Ring[] = [];
	for (let r = 0; r <= rows; r++) {
		const t = r / rows;
		const points: V3[] = [];
		for (let i = 0; i < sides; i++) {
			const a = (i / sides) * Math.PI * 2;
			const front = (1 - Math.cos(a)) / 2;
			const y = between(line(front), 1.782 + thick * 0.6, t ** 0.8);
			const [rx, rz, z] = skullAt(Math.min(Math.max(y, 1.63), 1.764));
			const out = thick * (r === 0 && y > 1.6 ? 0.45 : 1) + full * Math.sin(Math.PI * t);
			const k = r === rows ? 0 : 1;
			// Below the ears long hair hangs straight down instead of following the jaw.
			points.push([Math.sin(a) * (rx + out) * k, y, z + Math.cos(a) * (rz + out) * k]);
		}
		rings.push({ points, shade: r === 0 ? HEM : 1 });
	}
	const from = s.corners.length;
	s.loft(rings);
	for (const c of s.corners.slice(from))
		c.hold = [B.head, B.chest, clamp((1.56 - c.p[1]) / 0.14, 0, 0.85)];
}

export function hairOf(kind: Hair, fine: boolean): Shape {
	const s = new Shape().with(PAINT.hair, FACE);
	if (kind === 'bald') return s;
	if (kind === 'beanie' || kind === 'cap' || kind === 'sunhat') {
		s.with(PAINT.hair, FACE);
		if (fine) shell(s, kind === 'beanie' ? LINES.long : LINES.short, 0.01, fine);
		s.with(PAINT.accent, FACE);
		shell(s, LINES[kind === 'sunhat' ? 'cap' : kind], kind === 'beanie' ? 0.022 : 0.016, fine);
		if (kind !== 'beanie') brim(s, kind === 'sunhat', fine);
		return s;
	}
	if (kind === 'hood') {
		s.with(PAINT.top, FACE);
		shell(s, LINES.hood, 0.03, fine, 0.01);
		return s;
	}
	const line = kind === 'long' ? LINES.long : kind === 'fringe' ? LINES.fringe : LINES.short;
	shell(s, line, kind === 'short' ? 0.013 : 0.018, fine, kind === 'short' ? 0.004 : 0.01);
	if (kind === 'bun')
		s.turned(
			[0, 1.7, 0.125],
			[
				[0, -0.045],
				[0.034, -0.026],
				[0.044, 0],
				[0.034, 0.026],
				[0, 0.045]
			],
			fine ? 9 : 5
		);
	return s;
}

/** A visor to the front, or a brim all round. */
function brim(s: Shape, round: boolean, fine: boolean): void {
	const sides = fine ? 14 : 8;
	const y = 1.694;
	const arc = Array.from({ length: sides + 1 }, (_, i) => {
		const a = round ? (i / sides) * Math.PI * 2 : Math.PI * (0.62 + (0.76 * i) / sides);
		return [Math.sin(a), Math.cos(a)] as const;
	});
	const wide = round ? 0.085 : 0.075;
	for (let i = 0; i < sides; i++) {
		const [a, b] = [arc[i]!, arc[i + 1]!];
		const inner = ([x, z]: readonly [number, number]): V3 => [x * 0.084, y, z * 0.11 + 0.003];
		const edge = round ? 1 : Math.sin((i / sides) * Math.PI) * 0.5 + 0.5;
		const next = round ? 1 : Math.sin(((i + 1) / sides) * Math.PI) * 0.5 + 0.5;
		const outer = ([x, z]: readonly [number, number], k: number): V3 => [
			x * (0.084 + wide * k * (round ? 1 : 0.35)),
			y - 0.018 * k,
			z * (0.11 + wide * k)
		];
		s.quad(inner(a), outer(a, edge), outer(b, next), inner(b));
		s.quad(inner(b), outer(b, next), outer(a, edge), inner(a));
	}
}
