// Turns the pieces of a shape into corners for the graphics card. The table they lie in is the one
// of the city's people (people/chunks.ts): any number of different shapes is drawn in one call.
import { CORNERS, packNormal } from '../../engine/people/library';
import { type Material, MATERIALS, PIECE, PIECES } from '../door/contract';
import { cellsOf, sides, turned } from '../door/measure';

export const TEXELS = 2;
const WIDE = TEXELS * 4;
type V3 = readonly [number, number, number];
type Numbers = ArrayLike<number>;

/** Collects triangles of one shape, already where they belong in it. */
class Pen {
	readonly data: number[] = [];
	private turn = turned(0, 0, 0, new Float64Array(9));
	private at: V3 = [0, 0, 0];
	private ink = -1;
	private stuff = 0;

	piece(p: Numbers): void {
		this.turn = turned(p[10]!, p[11]!, p[12]!, new Float64Array(9));
		this.at = [p[7]!, p[8]!, p[9]!];
		this.ink = p[2]!;
		this.stuff = p[1]!;
	}

	/** `cord` is the share of a net's mesh that is cord; 0 is no net. */
	corner(p: V3, n: V3, u = 0, v = 0, cord = 0): void {
		const { turn: m, at, data } = this;
		const spun = (a: V3): V3 => [
			m[0]! * a[0] + m[1]! * a[1] + m[2]! * a[2],
			m[3]! * a[0] + m[4]! * a[1] + m[5]! * a[2],
			m[6]! * a[0] + m[7]! * a[1] + m[8]! * a[2]
		];
		const q = spun(p);
		data.push(q[0] + at[0], q[1] + at[1], q[2] + at[2], packNormal(spun(n)));
		data.push(this.ink, this.stuff + Math.min(Math.max(cord, 0), 0.9), u, v);
	}

	flat(...ring: V3[]): void {
		const [a, b, c] = ring as [V3, V3, V3];
		const [u, v] = [
			[b[0] - a[0], b[1] - a[1], b[2] - a[2]],
			[c[0] - a[0], c[1] - a[1], c[2] - a[2]]
		] as [V3, V3];
		const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
		const long = Math.hypot(...n) || 1;
		const way: V3 = [n[0] / long, n[1] / long, n[2] / long];
		for (let i = 2; i < ring.length; i++)
			for (const p of [ring[0]!, ring[i - 1]!, ring[i]!]) this.corner(p, way);
	}

	/** A skin between two rows of corners with normals of their own. */
	belt(low: readonly [V3, V3][], top: readonly [V3, V3][]): void {
		for (let i = 0; i + 1 < low.length; i++) {
			const four = [low[i]!, top[i]!, top[i + 1]!, low[i + 1]!];
			for (const k of [0, 1, 2, 0, 2, 3]) this.corner(...four[k]!);
		}
	}

	/** Something turned: rings of radius and height, each with the slope of its skin. */
	turnedBody(rings: readonly (readonly [r: number, y: number, up: number])[], n: number, deep = 1) {
		const rows = rings.map(([r, y, up]) => {
			const out = Math.sqrt(Math.max(1 - up * up, 0));
			return Array.from({ length: n + 1 }, (_, i): [V3, V3] => {
				const a = (i / n) * Math.PI * 2;
				const [c, s] = [Math.cos(a), Math.sin(a)];
				return [
					[c * r, y, s * r * deep],
					[c * out, up, s * out]
				];
			});
		});
		for (let i = 1; i < rows.length; i++) this.belt(rows[i - 1]!, rows[i]!);
	}

	disc(r: number, y: number, up: 1 | -1, n: number, deep: number): void {
		for (let i = 0; i < n; i++) {
			const at = (k: number): V3 => {
				const a = (k / n) * Math.PI * 2;
				return [Math.cos(a) * r, y, Math.sin(a) * r * deep];
			};
			const [a, b] = up > 0 ? [at(i + 1), at(i)] : [at(i), at(i + 1)];
			for (const p of [[0, y, 0] as V3, a, b]) this.corner(p, [0, up, 0]);
		}
	}
}

function box(pen: Pen, w: number, h: number, d: number, round: number): void {
	const r = Math.min(round, w / 2, h / 2, d / 2) * 0.999;
	const half = [w / 2, h / 2, d / 2];
	/** A corner of the box moved in along the axes that are not `axis`. */
	const at = (s: V3, axis: number): V3 =>
		[0, 1, 2].map((k) => s[k]! * (half[k]! - (k === axis ? 0 : r))) as unknown as V3;
	const signs = [-1, 1];
	for (let axis = 0; axis < 3; axis++) {
		const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
		const sign = (a: number, b: number, c: number): V3 => {
			const s = [0, 0, 0];
			[s[axis], s[u], s[v]] = [a, b, c];
			return s as unknown as V3;
		};
		for (const a of signs) {
			const ring = [sign(a, -1, -1), sign(a, 1, -1), sign(a, 1, 1), sign(a, -1, 1)];
			if (a < 0) ring.reverse();
			pen.flat(...ring.map((s) => at(s, axis)));
		}
		if (!round) continue;
		// The broken edge between the faces of u and v runs along the axis.
		for (const b of signs)
			for (const c of signs) {
				const [p, q] = [sign(-1, b, c), sign(1, b, c)];
				const ring = [at(p, u), at(q, u), at(q, v), at(p, v)];
				if (b * c < 0) ring.reverse();
				pen.flat(...ring);
			}
	}
	if (!round) return;
	for (const a of signs)
		for (const b of signs)
			for (const c of signs) {
				const s: V3 = [a, b, c];
				const ring = [at(s, 0), at(s, 1), at(s, 2)];
				if (a * b * c < 0) ring.reverse();
				pen.flat(...ring);
			}
}

function cylinder(pen: Pen, w: number, h: number, d: number, round: number): void {
	const n = sides(Math.max(w, d) / 2);
	const [r, y, deep] = [w / 2, h / 2, d / w];
	const e = Math.min(round, r, y) * 0.999;
	const slope = Math.SQRT1_2;
	pen.turnedBody(
		[
			[r, -y + e, 0],
			[r, y - e, 0]
		],
		n,
		deep
	);
	if (e > 0) {
		pen.turnedBody(
			[
				[r - e, -y, -slope],
				[r, -y + e, -slope]
			],
			n,
			deep
		);
		pen.turnedBody(
			[
				[r, y - e, slope],
				[r - e, y, slope]
			],
			n,
			deep
		);
	}
	pen.disc(r - e, y, 1, n, deep);
	pen.disc(r - e, -y, -1, n, deep);
}

function ball(pen: Pen, w: number, h: number, d: number): void {
	const n = sides(Math.max(w, d) / 2);
	const rows = Math.ceil(n / 2);
	const at = (i: number, k: number): [V3, V3] => {
		const [a, b] = [(k / rows) * Math.PI, (i / n) * Math.PI * 2];
		const way: V3 = [Math.sin(a) * Math.cos(b), -Math.cos(a), Math.sin(a) * Math.sin(b)];
		return [[(way[0] * w) / 2, (way[1] * h) / 2, (way[2] * d) / 2], way];
	};
	for (let k = 0; k < rows; k++)
		for (let i = 0; i < n; i++) {
			const [a, b, c, e] = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
			if (k + 1 < rows) for (const p of [a, b, c]) pen.corner(...p);
			if (k > 0) for (const p of [a, c, e]) pen.corner(...p);
		}
}

function ring(pen: Pen, w: number, thick: number, d: number): void {
	const n = sides(Math.max(w, d) / 2);
	const t = thick / 2;
	const row = (i: number) =>
		Array.from({ length: 9 }, (_, k): [V3, V3] => {
			const [a, b] = [(i / n) * Math.PI * 2, (k / 8) * Math.PI * 2];
			const way: V3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
			const [x, z] = [Math.cos(a) * (w / 2 - t), Math.sin(a) * (d / 2 - t)];
			return [[x + way[0] * t, way[1] * t, z + way[2] * t], way];
		});
	for (let i = 0; i < n; i++) pen.belt(row(i + 1), row(i));
}

function lathe(pen: Pen, list: Numbers): void {
	const points = Array.from({ length: list.length >> 1 }, (_, i) => [
		list[i * 2]!,
		list[i * 2 + 1]!
	]);
	const widest = Math.max(...points.map(([r]) => r!), 0);
	const slope = (i: number, k: number): readonly [number, number] => {
		const [dr, dy] = [points[k]![0]! - points[i]![0]!, points[k]![1]! - points[i]![1]!];
		const long = Math.hypot(dr, dy) || 1;
		return [dy / long, -dr / long];
	};
	for (let i = 0; i + 1 < points.length; i++) {
		const own = slope(i, i + 1);
		// A smooth curve is shaded round; where the line has a corner, the edge stays sharp.
		const up = (k: number, other: number) => {
			if (other < 0 || other >= points.length) return own[1];
			const next = other < k ? slope(other, k) : slope(k, other);
			if (own[0] * next[0] + own[1] * next[1] < 0.75) return own[1];
			const [a, b] = [own[0] + next[0], own[1] + next[1]];
			return b / (Math.hypot(a, b) || 1);
		};
		const [a, b] = [points[i]!, points[i + 1]!];
		const rows = [[a[0]!, a[1]!, up(i, i - 1)] as const, [b[0]!, b[1]!, up(i + 1, i + 2)] as const];
		pen.turnedBody(rows, sides(widest));
	}
}

function tube(pen: Pen, thick: number, list: Numbers): void {
	const n = Math.floor(list.length / 3);
	const at = (i: number): V3 => {
		const k = Math.min(Math.max(i, 0), n - 1) * 3;
		return [list[k]!, list[k + 1]!, list[k + 2]!];
	};
	const rows = Array.from({ length: n }, (_, i) => {
		const [p, a, b] = [at(i), at(i - 1), at(i + 1)];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
		const [x, y, z] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long, (b[2] - a[2]) / long];
		const up: V3 = Math.abs(y) > 0.9 ? [0, 0, 1] : [0, 1, 0];
		const s = [y * up[2] - z * up[1], z * up[0] - x * up[2], x * up[1] - y * up[0]];
		const wide = Math.hypot(...s) || 1;
		const side = s.map((v) => v / wide) as unknown as V3;
		const top: V3 = [
			side[1] * z - side[2] * y,
			side[2] * x - side[0] * z,
			side[0] * y - side[1] * x
		];
		return Array.from({ length: 9 }, (_, k): [V3, V3] => {
			const [c, e] = [Math.cos((k / 4) * Math.PI), Math.sin((k / 4) * Math.PI)];
			const way = [0, 1, 2].map((j) => side[j]! * c + top[j]! * e) as unknown as V3;
			return [[0, 1, 2].map((j) => p[j]! + (way[j]! * thick) / 2) as unknown as V3, way];
		});
	});
	for (let i = 1; i < rows.length; i++) pen.belt(rows[i]!, rows[i - 1]!);
}

function net(pen: Pen, w: number, h: number, [mesh = 0.05, cord = 0.004]: number[]): void {
	const four = [
		[-1, -1],
		[1, -1],
		[1, 1],
		[-1, 1]
	] as const;
	for (const side of [1, -1])
		for (const k of side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
			const [x, y] = [(four[k]![0] * w) / 2, (four[k]![1] * h) / 2];
			pen.corner([x, y, 0], [0, 0, side], x / mesh, y / mesh, Math.max(cord / mesh, 0.01));
		}
}

function board(pen: Pen, w: number, d: number, list: Numbers): void {
	const [across, deep, first] = cellsOf(list);
	const [a, b] = [w / across, d / deep];
	for (let i = first; i < across * deep; i++) {
		const [x, z] = [i % across, Math.floor(i / across)];
		if ((x + z) % 2 !== first) continue;
		const [x0, z0] = [x * a - w / 2, z * b - d / 2];
		pen.flat([x0, 0, z0 + b], [x0 + a, 0, z0 + b], [x0 + a, 0, z0], [x0, 0, z0]);
	}
}

/** Fills whole chunks: spare corners lie on the last one, where a triangle has no area. */
function whole(data: number[]): Float32Array {
	const count = data.length / WIDE;
	const out = new Float32Array(Math.ceil(count / CORNERS) * CORNERS * WIDE);
	out.set(data);
	for (let i = count; i * WIDE < out.length; i++)
		out.copyWithin(i * WIDE, (count - 1) * WIDE, count * WIDE);
	return out;
}

/** A shape from the numbers of its request, behind its own number. */
export function shapeData(row: Float64Array): Float32Array {
	const pen = new Pen();
	for (let at = 2, i = 0; i < row[1]!; i++) {
		const p = row.subarray(at, at + PIECE);
		const list = row.subarray(at + PIECE, at + PIECE + p[PIECE - 1]!);
		const [, , , round, w, h, d] = p as unknown as [
			number,
			number,
			number,
			number,
			number,
			number,
			number
		];
		pen.piece(p);
		const kind = PIECES[p[0]!]!;
		if (kind === 'box') box(pen, w, h, d, round);
		else if (kind === 'cylinder') cylinder(pen, w, h, d, round);
		else if (kind === 'ball') ball(pen, w, h, d);
		else if (kind === 'ring') ring(pen, w, h, d);
		else if (kind === 'lathe') lathe(pen, list);
		else if (kind === 'tube') tube(pen, w, list);
		else if (kind === 'net') net(pen, w, h, [...list]);
		else board(pen, w, d, list);
		at += PIECE + list.length;
	}
	return whole(pen.data);
}

/** A shape that comes as corners and triangles; its skin is shaded round where it is smooth. */
export function meshData(row: Float64Array): Float32Array {
	const [, stuff, ink, points, triangles] = row as unknown as [
		number,
		number,
		number,
		number,
		number
	];
	const p = row.subarray(5, 5 + points * 3);
	const index = row.subarray(5 + points * 3);
	const n = new Float64Array(points * 3);
	for (let t = 0; t < triangles * 3; t += 3) {
		const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3];
		const e = [0, 1, 2].map((k) => p[b + k]! - p[a + k]!);
		const f = [0, 1, 2].map((k) => p[c + k]! - p[a + k]!);
		const out = [0, 1, 2].map(
			(k) => e[(k + 1) % 3]! * f[(k + 2) % 3]! - e[(k + 2) % 3]! * f[(k + 1) % 3]!
		);
		for (const i of [a, b, c]) for (let k = 0; k < 3; k++) n[i + k]! += out[k]!;
	}
	const pen = new Pen();
	pen.piece([0, stuff, ink, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0]);
	for (const i of index) {
		const o = i * 3;
		const long = Math.hypot(n[o]!, n[o + 1]!, n[o + 2]!) || 1;
		pen.corner([p[o]!, p[o + 1]!, p[o + 2]!], [n[o]! / long, n[o + 1]! / long, n[o + 2]! / long]);
	}
	return whole(pen.data);
}
export const stuffOf = (name: Material): number => MATERIALS.indexOf(name);
