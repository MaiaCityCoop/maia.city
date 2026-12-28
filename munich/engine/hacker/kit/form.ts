// The one mould everything here is made in: iron, stone, concrete, rails and trains' masts. Every
// corner knows what it is made of and where it lies on its own face in metres, so that one
// material can set rivets along the edge of a plate and joints between two stones.
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';

export type V3 = readonly [number, number, number];

/** What a face is made of. The order is the shader's (skin.ts). */
export const KINDS = [
	'plain',
	'iron',
	'stone',
	'concrete',
	'asphalt',
	'paving',
	'rail',
	'rust',
	'wood',
	'glass',
	'lamp',
	'sheet'
] as const;
export type Kind = (typeof KINDS)[number];

export type Stuff = {
	kind: Kind;
	colour: number;
	/** 0 mirror, 1 chalk. */
	rough?: number;
	/** Rows of rivets along both edges of a plate; 0 none, 1 one row, 2 two rows. */
	rivets?: 0 | 1 | 2;
};

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Steps in a metre by which a place on a face is kept: fine ones for iron, whose rivets are a
 * centimetre wide, and coarse ones for what is longer than those reach, the street, which has
 * nothing smaller than a paving stone. */
const [FINE, COARSE] = [900, 75];
const FAR = 32_000 / FINE;
/** For the shader: the face as it was told. Its last number says which steps it was kept in. */
export const FACE_GLSL = `vec4(aFace.xy / (mod(aFace.w, 2.0) > 0.5 ? ${COARSE}.0 : ${FINE}.0), aFace.z / ${FINE}.0, floor(aFace.w * 0.5))`;

/** Four corners' places on their face, half as large as in floats. */
function pack(out: Int16Array, face: readonly number[], first: number): void {
	let wide = 0;
	for (let i = first; i < first + 16; i += 4)
		wide = Math.max(wide, Math.abs(face[i]!), Math.abs(face[i + 1]!));
	const step = wide > FAR ? COARSE : FINE;
	for (let i = first; i < first + 16; i += 4) {
		out[i] = Math.round(face[i]! * step);
		out[i + 1] = Math.round(face[i + 1]! * step);
		out[i + 2] = Math.round(face[i + 2]! * FINE);
		out[i + 3] = face[i + 3]! * 2 + (step === COARSE ? 1 : 0);
	}
}

/** Turns a place of the mould into one of the city. */
export type Place = (p: V3) => V3;

export class Form {
	private at: number[] = [];
	private normal: number[] = [];
	/** Metres along and across the face, half its width, and rivets + 4 * kind. */
	private face: number[] = [];
	private tint: number[] = [];
	private index: number[] = [];
	private stuff: Stuff = { kind: 'plain', colour: 0x808080 };
	/** Where the next faces go; without it they stay as they are told. */
	place: Place | null = null;
	/** Darkens what is written next: corners no light reaches. */
	shade = 1;

	of(stuff: Stuff): this {
		this.stuff = stuff;
		return this;
	}

	get triangles(): number {
		return this.index.length / 3;
	}

	/** Four corners, counter-clockwise as seen from the front, with their places on the face. */
	quad(
		a: V3,
		b: V3,
		c: V3,
		d: V3,
		uv?: readonly (readonly [number, number])[],
		half = 0,
		normals?: readonly V3[]
	): this {
		let p = [a, b, c, d];
		if (this.place) p = p.map(this.place);
		const flat = cross(sub(p[2]!, p[0]!), sub(p[3]!, p[1]!));
		if (Math.hypot(...flat) < 1e-9) return this;
		const n = unit(flat);
		const { kind, colour, rough = 0.6, rivets = 0 } = this.stuff;
		const first = this.at.length / 3;
		const long = Math.hypot(...sub(p[1]!, p[0]!));
		const high = Math.hypot(...sub(p[3]!, p[0]!));
		const own = uv ?? [
			[0, 0],
			[long, 0],
			[long, high],
			[0, high]
		];
		const code = rivets + 4 * KINDS.indexOf(kind);
		const rgb = [16, 8, 0].map((s) =>
			Math.min(Math.round(Math.sqrt(lin(((colour >> s) & 255) / 255) * this.shade) * 255), 255)
		);
		for (let i = 0; i < 4; i++) {
			this.at.push(...p[i]!);
			const m = normals?.[i] ?? n;
			this.normal.push(m[0] * 127, m[1] * 127, m[2] * 127, 0);
			this.face.push(own[i]![0], own[i]![1], half, code);
			this.tint.push(...rgb, Math.round(rough * 255));
		}
		this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
		return this;
	}

	/** A box between two corners, its faces measured in metres from the lower one. */
	box([x0, y0, z0]: V3, [x1, y1, z1]: V3, skip = ''): this {
		const f = (name: string, a: V3, b: V3, c: V3, d: V3, u: number, v: number) => {
			if (skip.includes(name)) return;
			const [w, h] = [Math.hypot(...sub(b, a)), Math.hypot(...sub(d, a))];
			this.quad(a, b, c, d, [
				[u, v],
				[u + w, v],
				[u + w, v + h],
				[u, v + h]
			]);
		};
		f('s', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], x0, y0);
		f('n', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], x0, y0);
		f('e', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], z0, y0);
		f('w', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], z0, y0);
		f('t', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], x0, z0);
		f('b', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], x0, z0);
		return this;
	}

	/**
	 * A bar with four flat sides from a to b, `wide` along `side` and `thick` square to it; the
	 * two broad faces carry the rivets. Metres along it begin at `u`.
	 */
	bar(a: V3, b: V3, side: V3, wide: number, thick: number, u = 0, ends = false): this {
		const way = unit(sub(b, a));
		const s = unit(add(side, way, -(side[0] * way[0] + side[1] * way[1] + side[2] * way[2])));
		const n = cross(s, way);
		const long = Math.hypot(...sub(b, a));
		const p = (end: V3, i: number, j: number): V3 =>
			add(add(end, s, (i * wide) / 2), n, (j * thick) / 2);
		const [w, h] = [wide / 2, thick / 2];
		const f = (i0: number, j0: number, i1: number, j1: number, half: number) =>
			this.quad(
				p(a, i0, j0),
				p(b, i0, j0),
				p(b, i1, j1),
				p(a, i1, j1),
				[
					[u, -half],
					[u + long, -half],
					[u + long, half],
					[u, half]
				],
				half
			);
		const { rivets } = this.stuff;
		f(1, 1, -1, 1, w);
		f(-1, -1, 1, -1, w);
		if (rivets) this.stuff = { ...this.stuff, rivets: 0 };
		f(1, -1, 1, 1, h);
		f(-1, 1, -1, -1, h);
		if (ends) {
			this.quad(p(a, -1, -1), p(a, -1, 1), p(a, 1, 1), p(a, 1, -1));
			this.quad(p(b, -1, 1), p(b, -1, -1), p(b, 1, -1), p(b, 1, 1));
		}
		if (rivets) this.stuff = { ...this.stuff, rivets };
		return this;
	}

	/** A round bar along some points; its normals make it round. */
	rod(points: readonly V3[], r: number | readonly number[], sides = 6): this {
		const rows = points.map((m, i) => {
			const d = unit(sub(points[Math.min(i + 1, points.length - 1)]!, points[Math.max(i - 1, 0)]!));
			const side = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
			const up = cross(side, d);
			const thick = typeof r === 'number' ? r : r[i]!;
			return Array.from({ length: sides + 1 }, (_, k) => {
				const a = (k / sides) * Math.PI * 2;
				const n = add(add([0, 0, 0], side, Math.cos(a)), up, Math.sin(a));
				return { p: add(m, n, thick), n };
			});
		});
		let u = 0;
		for (let i = 0; i + 1 < rows.length; i++) {
			const long = Math.hypot(...sub(points[i + 1]!, points[i]!));
			for (let k = 0; k < sides; k++) {
				const [a, b, c, d] = [
					rows[i]![k]!,
					rows[i]![k + 1]!,
					rows[i + 1]![k + 1]!,
					rows[i + 1]![k]!
				];
				const turned = this.place ? undefined : [a.n, b.n, c.n, d.n];
				this.quad(
					a.p,
					b.p,
					c.p,
					d.p,
					[
						[u, k * 0.05],
						[u, k * 0.05 + 0.05],
						[u + long, k * 0.05 + 0.05],
						[u + long, k * 0.05]
					],
					0,
					turned
				);
			}
			u += long;
		}
		return this;
	}

	/** Rows of points as one sheet; `uv` says where each lies on it. */
	sheet(rows: readonly (readonly V3[])[], uv: (r: number, c: number) => [number, number]): this {
		for (let r = 0; r + 1 < rows.length; r++)
			for (let c = 0; c + 1 < rows[r]!.length; c++)
				this.quad(rows[r]![c]!, rows[r]![c + 1]!, rows[r + 1]![c + 1]!, rows[r + 1]![c]!, [
					uv(r, c),
					uv(r, c + 1),
					uv(r + 1, c + 1),
					uv(r + 1, c)
				]);
		return this;
	}

	build(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
		g.setAttribute('normal', new BufferAttribute(new Int8Array(this.normal), 4, true));
		const face = new Int16Array(this.face.length);
		for (let i = 0; i < face.length; i += 16) pack(face, this.face, i);
		g.setAttribute('aFace', new BufferAttribute(face, 4));
		g.setAttribute('aTint', new BufferAttribute(new Uint8Array(this.tint), 4, true));
		g.setIndex(this.index);
		g.computeBoundingBox();
		g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere(new Vector3(), 0));
		this.at = this.normal = this.face = this.tint = this.index = [];
		return g;
	}
}
