// The mould of the building: every corner knows what it is made of, where it lies on its own face in
// metres and how it is painted, so one material (skin.ts) can draw all of it in a single call.
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';

export type V3 = readonly [number, number, number];
export type V2 = readonly [number, number];

/** What a face is made of; the order is the shader's. */
export const KINDS = [
	'paint',
	'step',
	'wall',
	'steel',
	'zinc',
	'sheet',
	'asphalt',
	'slabs',
	'plaster',
	'glass',
	'lamp',
	'print',
	'wood',
	'mesh',
	'net',
	'seat',
	'cloth'
] as const;
export type Kind = (typeof KINDS)[number];

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const ONE: readonly V2[] = [
	[0, 0],
	[1, 0],
	[1, 1],
	[0, 1]
];

type Many = Float32Array | Int8Array | Uint8Array;
/** A list of numbers that grows without making garbage for every corner. */
class Row<T extends Many> {
	n = 0;
	constructor(
		private readonly make: new (size: number) => T,
		public data = new make(4096)
	) {}
	push(...v: number[]): void {
		if (this.n + v.length > this.data.length) {
			const more = new this.make(this.data.length * 2);
			more.set(this.data);
			this.data = more;
		}
		for (const x of v) this.data[this.n++] = x;
	}
	/** Everything so far; the list is empty after it. */
	take(): T {
		const all = this.data.slice(0, this.n) as T;
		this.data = new this.make(16);
		this.n = 0;
		return all;
	}
}
/** A share as the whole number a byte holds. */
const byte = (v: number, most: number) => Math.round(Math.min(v, 1) * most);

export class Form {
	private readonly at = new Row(Float32Array);
	private readonly normal = new Row(Int8Array);
	private readonly face = new Row(Float32Array);
	private readonly tint = new Row(Uint8Array);
	private kind: Kind = 'paint';
	private rgb: V3 = [128, 128, 128];
	private rough = 153;
	/** A number of the kind's own: a stair's paint, which side of a wall, how far a thing sways. */
	extra = 0;

	of(kind: Kind, colour: number, rough = 0.7, extra = 0): this {
		this.kind = kind;
		const c = (s: number) => byte(Math.sqrt(lin(((colour >> s) & 255) / 255)), 255);
		this.rgb = [c(16), c(8), c(0)];
		this.rough = byte(rough, 255);
		this.extra = extra;
		return this;
	}

	get triangles(): number {
		return this.at.n / 6;
	}

	/** Four corners, counter-clockwise as seen from the front. */
	quad(a: V3, b: V3, c: V3, d: V3, uv?: readonly V2[], normals?: readonly V3[]): this {
		const flat = cross(sub(c, a), sub(d, b));
		if (Math.hypot(...flat) < 1e-9) return this;
		const n = unit(flat);
		const long = Math.hypot(...sub(b, a));
		const high = Math.hypot(...sub(d, a));
		const kind = KINDS.indexOf(this.kind);
		[a, b, c, d].forEach((p, i) => {
			this.at.push(p[0], p[1], p[2]);
			const m = normals?.[i] ?? n;
			this.normal.push(byte(m[0], 127), byte(m[1], 127), byte(m[2], 127), 0);
			const [u, v] = uv?.[i] ?? [ONE[i]![0] * long, ONE[i]![1] * high];
			this.face.push(u, v, this.extra, kind);
			this.tint.push(this.rgb[0], this.rgb[1], this.rgb[2], this.rough);
		});
		return this;
	}

	/** A piece of cloth, both its sides, whose left and right rim blow by different amounts. */
	sway(a: V3, b: V3, c: V3, d: V3, near: number, far: number): this {
		const uv: V2[] = [
			[near, a[1]],
			[far, b[1]],
			[far, c[1]],
			[near, d[1]]
		];
		for (const back of [false, true]) {
			const first = this.face.n;
			if (back) this.quad(b, a, d, c, [uv[1]!, uv[0]!, uv[3]!, uv[2]!]);
			else this.quad(a, b, c, d, uv);
			for (let i = 0; i < 4; i++)
				this.face.data[first + i * 4 + 2] = this.face.data[first + i * 4]!;
		}
		return this;
	}

	/** Four corners of a net or cloth that move by different amounts, so that no mesh tears. */
	loose(a: V3, b: V3, c: V3, d: V3, uv: readonly V2[], much: readonly number[]): this {
		const first = this.face.n;
		this.quad(a, b, c, d, uv);
		if (this.face.n > first) much.forEach((m, i) => (this.face.data[first + i * 4 + 2] = m));
		return this;
	}

	/** Seen from both sides. */
	both(a: V3, b: V3, c: V3, d: V3, uv?: readonly V2[]): this {
		this.quad(a, b, c, d, uv);
		return this.quad(b, a, d, c, uv && [uv[1]!, uv[0]!, uv[3]!, uv[2]!]);
	}

	/**
	 * A box on a turned base: `from` is a corner of the floor, `x` and `z` its two sides as vectors
	 * (x to z turns clockwise seen from above, as the stadium's axes do), `high` its height. Faces
	 * left out: t top, b bottom, 0..3 the sides beginning along x.
	 */
	block(from: V3, x: V3, z: V3, high: number, skip = 'b'): this {
		// Told the other way round it would show its inside.
		if (x[0] * z[2] - x[2] * z[0] < 0) [x, z] = [z, x];
		const up: V3 = [0, high, 0];
		const p = [from, add(from, x, 1), add(add(from, x, 1), z, 1), add(from, z, 1)];
		const q = p.map((v) => add(v, up, 1));
		const f = (name: string, i: number, j: number) => {
			if (!skip.includes(name)) this.quad(p[j]!, p[i]!, q[i]!, q[j]!);
		};
		f('0', 0, 1);
		f('1', 1, 2);
		f('2', 2, 3);
		f('3', 3, 0);
		if (!skip.includes('t')) this.quad(q[3]!, q[2]!, q[1]!, q[0]!);
		if (!skip.includes('b')) this.quad(p[0]!, p[1]!, p[2]!, p[3]!);
		return this;
	}

	/** An upright box between two corners. */
	box([x0, y0, z0]: V3, [x1, y1, z1]: V3, skip = ''): this {
		return this.block([x0, y0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], y1 - y0, skip);
	}

	/** A flat bar from a to b, `wide` along `side` and `thick` square to it. */
	bar(a: V3, b: V3, side: V3, wide: number, thick: number, ends = true): this {
		const way = unit(sub(b, a));
		const dot = side[0] * way[0] + side[1] * way[1] + side[2] * way[2];
		const s = unit(add(side, way, -dot));
		const n = cross(s, way);
		const p = (e: V3, i: number, j: number) => add(add(e, s, (i * wide) / 2), n, (j * thick) / 2);
		const f = (i: number, j: number, k: number, l: number) =>
			this.quad(p(a, i, j), p(b, i, j), p(b, k, l), p(a, k, l));
		f(1, 1, -1, 1);
		f(-1, -1, 1, -1);
		f(1, -1, 1, 1);
		f(-1, 1, -1, -1);
		if (!ends) return this;
		this.quad(p(a, 1, -1), p(a, 1, 1), p(a, -1, 1), p(a, -1, -1));
		return this.quad(p(b, 1, 1), p(b, 1, -1), p(b, -1, -1), p(b, -1, 1));
	}

	/** A round bar along some points. */
	rod(points: readonly V3[], r: number, sides = 6): this {
		const rows = points.map((m, i) => {
			const d = unit(sub(points[Math.min(i + 1, points.length - 1)]!, points[Math.max(i - 1, 0)]!));
			const side = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
			const up = cross(side, d);
			return Array.from({ length: sides + 1 }, (_, k) => {
				const a = (k / sides) * Math.PI * 2;
				const n = add(add([0, 0, 0], side, Math.cos(a)), up, Math.sin(a));
				return { p: add(m, n, r), n };
			});
		});
		for (let i = 0; i + 1 < rows.length; i++)
			for (let k = 0; k < sides; k++) {
				const [a, b] = [rows[i]![k]!, rows[i]![k + 1]!];
				const [c, d] = [rows[i + 1]![k + 1]!, rows[i + 1]![k]!];
				this.quad(b.p, a.p, d.p, c.p, undefined, [b.n, a.n, d.n, c.n]);
			}
		return this;
	}

	build(): BufferGeometry {
		const g = new BufferGeometry();
		const n = this.at.n / 3;
		g.setAttribute('position', new BufferAttribute(this.at.take(), 3));
		g.setAttribute('normal', new BufferAttribute(this.normal.take(), 4, true));
		g.setAttribute('aFace', new BufferAttribute(this.face.take(), 4));
		g.setAttribute('aTint', new BufferAttribute(this.tint.take(), 4, true));
		const index = new Uint32Array((n / 4) * 6);
		for (let q = 0, i = 0, a = 0; q < n / 4; q++, a += 4) {
			index[i++] = a;
			index[i++] = a + 1;
			index[i++] = a + 2;
			index[i++] = a;
			index[i++] = a + 2;
			index[i++] = a + 3;
		}
		g.setIndex(new BufferAttribute(index, 1));
		g.computeBoundingBox();
		g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere(new Vector3(), 0));
		return g;
	}
}
