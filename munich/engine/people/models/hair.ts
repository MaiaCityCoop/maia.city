// Hair and what is worn on it. Under all hair lies a cap that follows the skull down to a soft
// line; on it lie locks: ribbons that grow from the scalp, follow the way they are combed, fall
// under their own weight and end in points. The shader cuts every ribbon into strands.
import { B } from '../motion/bones';
import { between, chance, clamp } from '../random';
import { type Fine, MARKS, PAINT } from './paint';
import { type Hold, type Ring, Shape, unit, type V3 } from './shape';
import { headOf as face, trunkOf } from './grow/anatomy';
import { Field, soft } from './grow/field';
import { brim } from './hats';
import { type Comb, STYLES, stylesOf } from './styles';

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

/** The mark of the lowest ring of hair, caps and hoods; hair frays from there. */
export const HEM = 0.6;
const FACE: Hold = [B.head, 0, 0];
/** Ear height in the middle of the skull: directions over the head are taken from here. */
const MIDDLE: V3 = [0, 1.668, 0.006];
const SKULL = new Field(face({ sex: 'man' }).slice(0, 3));
const NECK = new Field(trunkOf('man'));

/** A direction over the head: round 0 looks ahead, a quarter turn right; up 0 is ear height. */
const toward = (round: number, up: number): V3 => [
	Math.sin(round) * Math.cos(up),
	Math.sin(up),
	-Math.cos(round) * Math.cos(up)
];
const over = (way: V3, off: number): V3 => {
	const far = SKULL.reach(MIDDLE, way, 0.16) + off;
	return [MIDDLE[0] + way[0] * far, MIDDLE[1] + way[1] * far, MIDDLE[2] + way[2] * far];
};
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];

/** Hair that has left the head goes along with the shoulders it lies on. */
const hangs = (p: V3): Hold => [B.head, B.chest, clamp((1.56 - p[1]) / 0.14, 0, 0.85)];

/** A shell over the skull down to a line, given as the angle it reaches at every side. */
function shell(
	s: Shape,
	line: (round: number) => number,
	off: (t: number, round: number) => number,
	sides: number,
	rows: number
): void {
	const rings: Ring[] = [];
	for (let r = 0; r <= rows; r++) {
		// The lowest row is a finger wide: there the line of the hair frays.
		const t = r ? 0.07 + (0.93 * (r - 1)) / (rows - 1) : 0;
		const points = Array.from({ length: sides }, (_, i): V3 => {
			const round = Math.PI * (1 - (i / sides) * 2);
			const up = between(line(round), Math.PI / 2, t);
			return over(toward(round, r === rows ? Math.PI / 2 : up), off(t, round));
		});
		rings.push({ points, shade: r === 0 ? HEM : 1, holds: points.map(hangs) });
	}
	s.loft(rings);
}

/** Which way hair is combed at a point of the scalp; `n` is the way out of the head there. */
function combed({ comb, part }: Comb, p: V3, n: V3, side: number): V3 {
	const down: V3 = [0, -1, 0];
	const top = soft(0.35, 0.9, n[1]);
	const want: Record<Comb['comb'], V3> = {
		// From the parting to both sides, away from the face, then down.
		parted: [side * top * 1.6, -1 + top * 0.6, 0.35 * soft(0.02, -0.06, p[2])],
		aside: [-Math.sign(part || 1) * top * 1.5, -1 + top, -0.35 * top],
		back: [0, -0.35 + 0.25 * top, 1],
		ahead: [0.25 * side, -0.8, -0.9 * top],
		knot: [0, 0.35 - 0.5 * soft(1.7, 1.76, p[1]), 1]
	};
	const way = want[comb] ?? down;
	const out = dot(way, n);
	return unit([way[0] - n[0] * out, way[1] - n[1] * out, way[2] - n[2] * out]);
}

/** Free hair falls straight, closes in on the neck and leaves the face open. */
function falling(t: V3, [x, , z]: V3, off: number): V3 {
	const far = Math.hypot(x, z - 0.022) || 1;
	const pull = clamp((far - 0.076 - off) * 14, -0.6, 0.9);
	return unit([
		t[0] * 0.45 - (x / far) * pull,
		t[1] * 0.45 - 0.85,
		t[2] * 0.45 - ((z - 0.022) / far) * pull + 0.75 * soft(0.0, -0.05, z)
	]);
}

/** The way of one lock from its root to its tip. */
function lock(c: Comb, n: number, steps: number): V3[] {
	const [a, b, d, e] = [0, 1, 2, 3].map((k) => chance(n, 60 + k)) as [
		number,
		number,
		number,
		number
	];
	const round = (a * 2 - 1) * Math.PI;
	const low = c.line(round);
	const up = low + (Math.PI / 2 - low) * (1 - Math.sqrt(1 - b * 0.98));
	let way = toward(round, up);
	let p = over(way, c.off * 0.4);
	const side = Math.sign(p[0] - (c.comb === 'parted' ? c.part * 0.03 : 0)) || 1;
	const top = soft(0.3, 0.8, way[1]);
	// Long hair ends at one height, whichever part of the head it grows from.
	const long = c.to
		? up * 0.1 + Math.max(1.668 - c.to, 0.03) + (d - 0.6) * 0.045
		: between(c.sides, c.top, top) * (0.75 + 0.5 * d);
	const each = long / (steps - 1);
	const path: V3[] = [p];
	let t: V3 = combed(c, p, way, side);
	let off = c.off * (0.55 + 0.75 * e);
	for (let i = 1; i < steps; i++) {
		const k = i / (steps - 1);
		const free = p[1] < 1.62 && long > 0.09;
		if (!free) {
			const want = combed(c, p, way, side);
			t = unit([0, 1, 2].map((j) => t[j]! * 0.35 + want[j]!) as unknown as V3);
		} else t = falling(t, p, c.off * (0.6 + 1.8 * e));
		const wave = c.curl * 0.9 * Math.sin(k * (7 + 9 * c.curl) + a * 40);
		const across = cross(t, way);
		p = [0, 1, 2].map((j) => p[j]! + t[j]! * each + across[j]! * wave * each) as unknown as V3;
		way = unit([p[0] - MIDDLE[0], p[1] - MIDDLE[1], p[2] - MIDDLE[2]]);
		off =
			c.off * (0.55 + 0.75 * e) * (1 - 0.35 * k) +
			c.lift * Math.sin(Math.PI * Math.min(k + 0.2, 1)) * top;
		if (!free) p = over(way, Math.max(off, 0.002));
		else {
			// It lies on the neck and the shoulders instead of running through them.
			const deep = NECK.at(p[0], p[1], p[2]) - 0.012 - 0.01 * e;
			if (deep < 0) {
				const n2 = NECK.out(p);
				p = [p[0] - n2[0] * deep, p[1] - n2[1] * deep, p[2] - n2[2] * deep];
			}
		}
		path.push(p);
	}
	return path;
}

/** A ribbon along a path, narrow at its tip. Its corners say where on it they are. */
function ribbon(s: Shape, path: readonly V3[], wide: number, id: number, blunt = false): void {
	const rows = path.map((p, i) => {
		const [q, r] = [path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!];
		const t = unit([q[0] - r[0], q[1] - r[1], q[2] - r[2]]);
		const from: V3 = p[1] > 1.6 ? MIDDLE : [0, p[1], 0.02];
		const n = unit([p[0] - from[0], p[1] - from[1], p[2] - from[2]]);
		const side = unit(cross(t, n));
		const v = i / (path.length - 1);
		const w =
			wide *
			(blunt ? 0.8 + 0.5 * v - 0.4 * v ** 6 : 0.75 + 0.45 * Math.sin(Math.PI * v) - 0.5 * v * v);
		return [-1, 1].map((k) => ({
			p: [0, 1, 2].map((j) => p[j]! + side[j]! * w * k) as unknown as V3,
			n: unit([0, 1, 2].map((j) => n[j]! + side[j]! * k * 0.45) as unknown as V3),
			mark: (1 + (k > 0 ? 2 : 0) + Math.round(v * 15) * 4 + (id % 64) * 64) / MARKS
		}));
	});
	const put = ({ p, n, mark }: { p: V3; n: V3; mark: number }) =>
		s.corners.push({ p, n, mark, paint: s.paint, hold: hangs(p), shade: 1 });
	for (let i = 0; i + 1 < rows.length; i++) {
		const [[a, b], [c, d]] = [rows[i]!, rows[i + 1]!] as [(typeof rows)[0], (typeof rows)[0]];
		for (const corner of [a!, b!, d!, a!, d!, c!]) put(corner);
	}
}

/** What is tied at the back: a tail that swings from a band, or a knot. */
function tied(s: Shape, c: Comb, fine: Fine): void {
	const at: V3 = [0, c.tie!.y, c.tie!.z];
	const count = fine === 'closest' ? 46 : fine ? 22 : 7;
	const steps = fine ? 6 : 4;
	for (let i = 0; i < count; i++) {
		const [a, b, d] = [0, 1, 2].map((k) => chance(i, 90 + k)) as [number, number, number];
		const turn = a * Math.PI * 2;
		const path = Array.from({ length: steps }, (_, k): V3 => {
			const t = k / (steps - 1);
			if (c.tie!.knot) {
				const r = c.tie!.knot * (0.75 + 0.35 * b);
				const w = turn + t * 2.6;
				const lift = (d - 0.5) * 2 * r * 0.8;
				const flat = Math.sqrt(Math.max(r * r - lift * lift, 0));
				return [Math.cos(w) * flat, at[1] + Math.sin(w) * flat, at[2] + 0.012 + lift];
			}
			const wide = 0.007 + 0.021 * Math.sin(Math.PI * Math.min(t * 0.75 + 0.08, 1));
			const fall = t * t * c.top * (0.85 + 0.3 * d);
			return [
				Math.cos(turn) * wide * (0.4 + 0.6 * b) + c.curl * 0.012 * Math.sin(t * 9 + a * 6),
				at[1] + 0.012 * Math.sin(t * 3) - fall,
				at[2] + 0.04 * Math.sin(Math.min(t * 2.2, 1.6)) + Math.sin(turn) * wide * 0.6
			];
		});
		ribbon(s, path, fine === 'closest' ? 0.008 : fine ? 0.012 : 0.02, i);
	}
}

/** Under the locks of long hair a curtain from ear to ear round the back, so none shows the neck. */
function curtain(s: Shape, low: number, off: number, fine: Fine): void {
	const [sides, rows] = fine === 'closest' ? [16, 6] : fine ? [10, 4] : [6, 2];
	const rings: Ring[] = [];
	for (let r = 0; r <= rows; r++) {
		const t = r / rows;
		const points = Array.from({ length: sides + 1 }, (_, i): V3 => {
			const a = (1 - (i / sides) * 2) * 1.75;
			// It ends a little higher at the sides.
			const y = between(low + 0.02 + 0.02 * Math.abs(a) ** 2, 1.69, t);
			const way: V3 = [Math.sin(a), 0, Math.cos(a)];
			const from: V3 = [0, y, 0.02];
			const neck = y < 1.6 ? NECK.reach(from, way, 0.16) + 0.008 : 0;
			const far = Math.max(neck, between(0.076, 0.082, t) + off * 0.35);
			return [way[0] * far, y, 0.02 + way[2] * far];
		});
		rings.push({ points, shade: r === 0 ? HEM : 1, holds: points.map(hangs) });
	}
	s.loft(rings, false);
}

/** The lowest corners fray, whichever part of the hair they belong to. */
function fray(s: Shape): Shape {
	const low = Math.min(...s.corners.map((c) => c.p[1]));
	for (const c of s.corners) if (c.p[1] < low + 0.005) c.shade = HEM;
	return s;
}

function grow(s: Shape, c: Comb, fine: Fine): void {
	const close = fine === 'closest';
	const bump = (round: number, t: number) =>
		1 + 0.25 * Math.sin(round * 5 + c.part * 3) * Math.sin(t * 6);
	shell(
		s,
		c.line,
		(t, round) =>
			(0.002 + c.off * 0.75 * soft(0, 0.35, t) + c.lift * 0.6 * soft(0.45, 0.9, t)) *
			bump(round, t),
		close ? 26 : fine ? 18 : 10,
		close ? 9 : fine ? 6 : 4
	);
	const thin = c.many ?? 1;
	const count = Math.round((close ? 170 : fine ? 64 : 16) * thin);
	const steps = close
		? c.sides > 0.1
			? 8
			: 5
		: fine
			? c.sides > 0.1
				? 6
				: 4
			: c.sides > 0.1
				? 5
				: 3;
	const wide = (close ? 0.0088 : fine ? 0.0135 : 0.024) * (c.wide ?? 1);
	for (let i = 0; i < count; i++) ribbon(s, lock(c, i, steps), wide, i, !!c.to);
	if (c.to) curtain(s, c.to, c.off, fine);
	if (c.tie) tied(s, c, fine);
}

const HATS = {
	beanie: { line: (r: number) => 0.02 + 0.3 * soft(1.7, 0.6, Math.abs(r)), off: 0.013 },
	cap: { line: (r: number) => 0.16 + 0.13 * Math.cos(r), off: 0.011 },
	sunhat: { line: (r: number) => 0.2 + 0.08 * Math.cos(r), off: 0.014 },
	hood: { line: (r: number) => -0.95 + 1.35 * soft(1.35, 0.75, Math.abs(r)), off: 0.026 }
} as const;

/** `style` counts through the ways a kind of hair is cut and combed. */
export function hairOf(kind: Hair, fine: Fine, style = 0): Shape {
	const s = new Shape().with(PAINT.hair, FACE);
	if (kind === 'bald') return s;
	if (kind === 'short' || kind === 'long' || kind === 'bun' || kind === 'fringe') {
		const names = stylesOf(kind);
		grow(s, STYLES[names[style % names.length]!]!, fine);
		return fray(s);
	}
	const { line, off } = HATS[kind];
	if (kind !== 'hood' && fine) grow(s, STYLES[kind === 'beanie' ? 'underhat' : 'undercap']!, fine);
	s.with(kind === 'hood' ? PAINT.top : PAINT.accent, FACE);
	const sides = fine ? 24 : 10;
	const rib = kind === 'beanie' ? 0.006 : 0;
	const high =
		kind === 'cap' ? 0.012 : kind === 'sunhat' ? 0.02 : kind === 'beanie' ? 0.012 : 0.004;
	shell(
		s,
		line,
		(t, round) =>
			off +
			rib * soft(0.28, 0.2, t) +
			high * Math.sin(Math.PI * Math.min(t * 1.2, 1)) * (0.7 + 0.3 * Math.cos(round)),
		sides,
		fine ? 8 : 4
	);
	if (kind === 'cap' || kind === 'sunhat') brim(s, kind === 'sunhat', !!fine);
	return s;
}
