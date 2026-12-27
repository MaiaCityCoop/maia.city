// Cloth, sleeves, shoes and arms are all sheets over two numbers: `u` around, `v` along. Normals
// come from the sheet itself, so a hem that turns inward is lit like one.
import type { Hold } from '../bones';
import type { Clay, Stuff } from '../clay';
import { cross, sub, unit, type V3 } from '../hand/measure';

export type Sheet = {
	stuff: Stuff | ((u: number, v: number) => Stuff);
	/** Cells around and along; `rows` may list the places along instead. */
	around: number;
	rows: number | readonly number[];
	at: (u: number, v: number) => V3;
	hold: (u: number, v: number, p: V3) => Hold;
	/** Metres of cloth around and along, for its threads. */
	uv: (u: number, v: number, p: V3) => readonly [number, number];
	/** How strongly it lies in folds, 0 to 1. */
	folds?: (u: number, v: number) => number;
	/** Which side is out: 1 when `u` runs to the right as seen from outside and `v` down. */
	out?: 1 | -1;
	/** The first and the last column are the same line. */
	closed?: boolean;
};

export const steps = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i / n);

export function sheet(clay: Clay, s: Sheet): number[][] {
	const rows = typeof s.rows === 'number' ? steps(s.rows) : s.rows;
	const e = 0.004;
	const wrap = (u: number) => (s.closed ? u - Math.floor(u) : Math.min(Math.max(u, 0), 1));
	const from = rows[0]!;
	const to = rows[rows.length - 1]!;
	const keep = (v: number) => Math.min(Math.max(v, from), to);
	const ids = rows.map((v) =>
		steps(s.around).map((u) => {
			const p = s.at(u, v);
			const across = sub(s.at(wrap(u + e), v), s.at(wrap(u - e), v));
			const along = sub(s.at(u, keep(v + e)), s.at(u, keep(v - e)));
			let n = cross(along, across);
			// Where a sheet closes to a point there is no way across; it looks the way it runs.
			if (Math.hypot(...n) < 1e-12) n = along;
			const k = s.out ?? 1;
			const out = unit([n[0] * k, n[1] * k, n[2] * k]);
			const stuff = typeof s.stuff === 'string' ? s.stuff : s.stuff(u, v);
			return clay.put(stuff, {
				p,
				n: out,
				uv: s.uv(u, v, p),
				hold: s.hold(u, v, p),
				deep: s.folds?.(u, v) ?? 0.3
			});
		})
	);
	clay.grid(ids);
	return ids;
}

/** Rows of numbers over a height, joined by a smooth curve; heights go down. */
export function curve(table: readonly (readonly number[])[]): (at: number, k: number) => number {
	return (at, k) => {
		const n = table.length;
		if (at >= table[0]![0]!) return table[0]![k]!;
		if (at <= table[n - 1]![0]!) return table[n - 1]![k]!;
		let i = 0;
		while (table[i + 1]![0]! > at) i++;
		const row = (j: number) => table[Math.min(Math.max(j, 0), n - 1)]!;
		const [a, b, c, d] = [row(i - 1), row(i), row(i + 1), row(i + 2)];
		const h = c[0]! - b[0]!;
		const u = (at - b[0]!) / h;
		const slope = (p: readonly number[], q: readonly number[]) =>
			((q[k]! - p[k]!) / (q[0]! - p[0]! || 1)) * h;
		const [m0, m1] = [slope(a, c), slope(b, d)];
		const [u2, u3] = [u * u, u * u * u];
		return (
			(2 * u3 - 3 * u2 + 1) * b[k]! +
			(u3 - 2 * u2 + u) * m0 +
			(3 * u2 - 2 * u3) * c[k]! +
			(u3 - u2) * m1
		);
	};
}

export const soft = (a: number, b: number, v: number): number => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
/** A corner of an oval ring: `u` once around, from the back over the right side to the front. */
export function ring(
	u: number,
	wide: number,
	front: number,
	back: number,
	n = 2.3
): [number, number] {
	const a = u * Math.PI * 2;
	const [s, c] = [Math.sin(a), Math.cos(a)];
	const e = 2 / n;
	const x = Math.sign(s) * Math.abs(s) ** e * wide;
	const z = Math.sign(c) * Math.abs(c) ** e * (c > 0 ? back : front);
	return [x, z];
}
/** Shares along a chain of bones: `list` holds each bone with the place where it takes over. */
export function chained(
	at: number,
	list: readonly (readonly [bone: number, from: number])[],
	wide: number
): Hold {
	const out: [number, number][] = [];
	let rest = 1;
	for (let i = list.length - 1; i > 0; i--) {
		const [bone, from] = list[i]!;
		const own = soft(from - wide, from + wide, at);
		if (own * rest > 0.003) out.push([bone, own * rest]);
		rest *= 1 - own;
	}
	if (rest > 0.003 || !out.length) out.push([list[0]![0], rest]);
	return out.sort((a, b) => b[1] - a[1]).slice(0, 4);
}
