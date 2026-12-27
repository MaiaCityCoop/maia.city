// Hops and fir as they hang in a hall: garlands from column to column, rings round the columns,
// great wreaths. Far away a lumpy skin; near by single leaves and cones on it, each its own card.
import { luck } from '../plan';
import { Loam, type Stuff, type V3 } from './clay';

export type Green = 'fir' | 'hops';
const HUE: Record<Green, number> = { fir: 0x24421f, hops: 0x5a5f2a };

/** A small card somewhere, looking along `out` and turned by `turn`. */
function card(c: Loam, p: V3, out: V3, turn: number, half: number): void {
	const flat = Math.hypot(out[0], out[2]) || 1e-4;
	const u: V3 = [-out[2] / flat, 0, out[0] / flat];
	const w: V3 = [
		u[1] * out[2] - u[2] * out[1],
		u[2] * out[0] - u[0] * out[2],
		u[0] * out[1] - u[1] * out[0]
	];
	const [s, t] = [Math.sin(turn) * half, Math.cos(turn) * half];
	const at = (a: number, b: number): V3 => [
		p[0] + u[0] * a + w[0] * b,
		p[1] + u[1] * a + w[1] * b,
		p[2] + u[2] * a + w[2] * b
	];
	c.pane(
		at(-t + s, -s - t),
		at(t + s, s - t),
		at(t - s, s + t),
		at(-t - s, -s + t),
		[0, 0],
		[1, 1]
	);
}

/** Leaves over a body of points: `where` gives for two chances a place and the way it faces. */
export function leaves(
	c: Loam,
	kind: Green,
	n: number,
	size: number,
	where: (a: number, b: number) => { p: V3; out: V3 }
): void {
	for (let i = 0; i < n; i++) {
		const [a, b, d, e, f] = [1, 2, 3, 4, 5].map((k) => luck(i, k, n)) as [
			number,
			number,
			number,
			number,
			number
		];
		const { p, out } = where(a, b);
		// None lies flat on the body: each is turned a little its own way and stands off it.
		const own: V3 = [out[0] + (d - 0.5) * 1.3, out[1] + (e - 0.5) * 1.1, out[2] + (f - 0.5) * 1.3];
		const l = Math.hypot(...own) || 1;
		const way: V3 = [own[0] / l, own[1] / l, own[2] / l];
		const cone = kind === 'hops' && luck(i, 6, n) < 0.42;
		const green =
			kind === 'hops'
				? [0x676f30, 0x55602a, 0x747a38, 0x474f24][Math.floor(d * 4)]!
				: [0x2c5426, 0x1f3f1c, 0x386030, 0x274a20][Math.floor(d * 4)]!;
		c.of(cone ? [0xa39c55, 0x938d4a, 0xb0a662][Math.floor(e * 3)]! : green, 'leaf');
		card(c, p, way, cone ? 0 : f * 6.28, size * (cone ? 0.75 : 0.8 + 0.5 * e));
	}
}

/** A line that hangs between two points, `sag` metres deep in its middle. */
export function hanging(a: V3, b: V3, sag: number, n = 10): V3[] {
	return Array.from({ length: n + 1 }, (_, i): V3 => {
		const t = i / n;
		return [
			a[0] + (b[0] - a[0]) * t,
			a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
			a[2] + (b[2] - a[2]) * t
		];
	});
}

/** A garland along a line; `fine` 0 is the bare skin, 1 with leaves round its rim, 2 all leaves. */
export function garland(
	c: Loam,
	kind: Green,
	line: readonly V3[],
	r: number,
	fine: 0 | 1 | 2
): Loam {
	const thick = line.map((_, i) => r * (0.82 + 0.3 * luck(i, line.length, 7)));
	c.of(HUE[kind], kind as Stuff).tube(line, thick, fine ? 8 : 5);
	if (!fine) return c;
	let long = 0;
	for (let i = 1; i < line.length; i++) long += Math.hypot(...sub(line[i]!, line[i - 1]!));
	const size = kind === 'hops' ? 0.045 : 0.034;
	leaves(
		c,
		kind,
		Math.round(long * (fine === 2 ? 120 : 34) * (r / 0.13)),
		fine === 2 ? size : size * 1.7,
		(a, b) => {
			const t = a * (line.length - 1);
			const i = Math.min(Math.floor(t), line.length - 2);
			const [p, q, f] = [line[i]!, line[i + 1]!, t - i];
			const d = sub(q, p);
			const l = Math.hypot(...d) || 1;
			const side: V3 = Math.abs(d[1] / l) > 0.9 ? [1, 0, 0] : norm([d[2], 0, -d[0]]);
			const top = cross([d[0] / l, d[1] / l, d[2] / l], side);
			const [u, v] = [Math.cos(b * 6.283), Math.sin(b * 6.283)];
			const out: V3 = [0, 1, 2].map((k) => side[k]! * u + top[k]! * v) as unknown as V3;
			const by = r * 1.02;
			return {
				p: [0, 1, 2].map((k) => p[k]! + d[k]! * f + out[k]! * by) as unknown as V3,
				out
			};
		}
	);
	return c;
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const norm = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

/** A drum of hops as thick as a man is tall, open below, with shoots that trail out of it. */
export function hopRing(r: number, fine: 0 | 1 | 2): Loam {
	const c = new Loam();
	const sides = fine ? 30 : 18;
	const high = r * 0.62;
	const lump = (a: number, k: number) =>
		0.13 * Math.sin(a * 5 + k * 1.7) + 0.09 * Math.sin(a * 11 + k * 2.9) + 0.05 * Math.sin(a * 23);
	// Rows from the inner rim below, out and up, over the top, back in.
	const rows: V3[] = [
		[r * 0.62, -high * 0.42, 0],
		[r * 0.92, -high * 0.62, 1],
		[r * 1.02, -high * 0.2, 2],
		[r * 1.04, high * 0.25, 3],
		[r * 0.93, high * 0.56, 4],
		[r * 0.66, high * 0.6, 5],
		[r * 0.55, high * 0.2, 6]
	];
	const point = (a: number, i: number): V3 => {
		const [q, y] = rows[i]!;
		const out = q + lump(a, i) * r * 0.55;
		return [Math.cos(a) * out, y + lump(a + 2, i + 3) * r * 0.5, Math.sin(a) * out];
	};
	c.of(HUE.hops, 'hops');
	const first = c.corners;
	rows.forEach((_, i) => {
		for (let k = 0; k <= sides; k++) {
			const a = (k / sides) * Math.PI * 2;
			const p = point(a, i);
			const before = rows[Math.max(i - 1, 0)]!;
			const after = rows[Math.min(i + 1, rows.length - 1)]!;
			const [dr, dy] = [after[0] - before[0], after[1] - before[1]];
			const l = Math.hypot(dr, dy) || 1;
			c.corner(p, [(Math.cos(a) * dy) / l, -dr / l, (Math.sin(a) * dy) / l], [a * r, i * 0.3]);
		}
	});
	const w = sides + 1;
	for (let i = 1; i < rows.length; i++)
		for (let k = 1; k < w; k++) {
			const q = first + i * w + k;
			c.index.push(q - w - 1, q - w, q, q - w - 1, q, q - 1);
		}
	// Shoots that hang down all round, no two equally long.
	const shoots = fine ? 34 : 14;
	for (let k = 0; k < shoots; k++) {
		const a = (k / shoots) * Math.PI * 2 + luck(k, 3) * 0.2;
		const long = r * (0.2 + 0.75 * luck(k, 4) ** 2);
		const by = r * (0.8 + 0.22 * luck(k, 5));
		const top: V3 = [Math.cos(a) * by, -high * 0.45, Math.sin(a) * by];
		const line = hanging(top, [top[0] * 1.02, top[1] - long, top[2] * 1.02], 0, 3);
		if (fine) garland(c, 'hops', line, 0.055, fine);
		else c.of(HUE.hops, 'hops').tube(line, [0.1, 0.08, 0.03], 4);
	}
	if (!fine) return c;
	leaves(
		c,
		'hops',
		fine === 2 ? Math.round(1500 * r) : Math.round(520 * r),
		fine === 2 ? 0.05 : 0.085,
		(a, b) => {
			const t = 0.4 + b * (rows.length - 1.4);
			const i = Math.min(Math.floor(t), rows.length - 2);
			const [p, q] = [point(a * 6.283, i), point(a * 6.283, i + 1)];
			const f = t - i;
			const at: V3 = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
			const [ca, sa] = [Math.cos(a * 6.283), Math.sin(a * 6.283)];
			const up = [-0.7, -0.35, 0, 0.3, 0.8, 1, 0.6][i]!;
			return { p: at, out: norm([ca, up, sa]) };
		}
	);
	return c;
}
