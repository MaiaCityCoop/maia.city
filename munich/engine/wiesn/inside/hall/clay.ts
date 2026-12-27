// What a hall is moulded from: the beer garden's kit of boards, tubes and turned bodies, in which
// every corner also says what it is made of. One material (skin.ts) draws all of it.
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Float32BufferAttribute,
	Int8BufferAttribute,
	type Matrix4
} from 'three';
import { Mould, type V2, type V3 } from '../../../lake/seehaus/mould';

export type { V2, V3 } from '../../../lake/seehaus/mould';

/** What a corner is made of; the numbers are read in stuffs.glsl.ts. */
export const STUFF = {
	paint: 0,
	timber: 1,
	boards: 2,
	floor: 3,
	table: 4,
	bench: 5,
	/** The ceiling's cloth: uv is across the hall and along it, in metres. */
	ceiling: 6,
	/** Woven cloth with lozenges in the colour of the corner and white; plain cloth. */
	lozenge: 7,
	linen: 8,
	/** Fir and hops: far away a rough skin, near by single leaves. */
	fir: 9,
	hops: 10,
	leaf: 11,
	/** What shines: lamp glass, bulbs in rows along u, a fire. */
	lamp: 12,
	bulbs: 13,
	fire: 14,
	steel: 15,
	brass: 16,
	/** Beer in rows of glasses: uv in metres along the row and up. */
	mugs: 17,
	sign: 18,
	/** A pane with the day behind it. */
	pane: 19,
	roast: 20,
	ribbon: 21,
	ornament: 22,
	flag: 23,
	/** Air that shines in the doors by day. */
	veil: 24,
	/** The canvas itself, behind lengths of cloth; beer in a litre glass; hide of a drum; paper. */
	canvas: 25,
	mug: 26,
	skin: 27,
	paper: 28,
	/** The same as roast, but it lies on a plate and does not turn. */
	meat: 29
} as const;
export type Stuff = keyof typeof STUFF;

const mixer = new Color();
export const linear = (hex: number): V3 => {
	mixer.set(hex);
	return [mixer.r, mixer.g, mixer.b];
};

export class Loam extends Mould {
	readonly codes: number[] = [];
	private code = 0;

	/** What comes next: its colour as 0xrrggbb and its stuff. */
	of(hex: number, stuff: Stuff = 'paint'): this {
		this.tint = linear(hex);
		this.code = STUFF[stuff];
		return this;
	}

	override corner(p: V3, n: V3, uv: V2, shade = 1): number {
		this.codes.push(this.code);
		return super.corner(p, n, uv, shade);
	}

	override join(other: Mould, by: Matrix4): this {
		super.join(other, by);
		if (other instanceof Loam) for (const c of other.codes) this.codes.push(c);
		else for (let i = 0; i < other.corners; i++) this.codes.push(this.code);
		return this;
	}

	/** Four corners with uv of one's own: `at` is where the first lies, `size` how much they span. */
	pane(a: V3, b: V3, c: V3, d: V3, at: V2, size: V2): this {
		const first = this.corners;
		this.quad(a, b, c, d);
		const uv = [at, [at[0] + size[0], at[1]], [at[0] + size[0], at[1] + size[1]]] as V2[];
		uv.push([at[0], at[1] + size[1]]);
		uv.forEach((v, i) => {
			this.uv[(first + i) * 2] = v[0];
			this.uv[(first + i) * 2 + 1] = v[1];
		});
		return this;
	}

	/** A beam from one point to another, `wide` across and `high` upright; uv runs along it. */
	beam(a: V3, b: V3, wide: number, high: number): this {
		const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
		const flat = Math.hypot(d[0], d[2]);
		const side: V3 = flat > 1e-4 ? [d[2] / flat, 0, -d[0] / flat] : [1, 0, 0];
		const long = Math.hypot(flat, d[1]) || 1;
		const up: V3 = [
			(side[1] * d[2] - side[2] * d[1]) / -long,
			(side[2] * d[0] - side[0] * d[2]) / -long,
			(side[0] * d[1] - side[1] * d[0]) / -long
		];
		const at = (p: V3, s: number, t: number): V3 =>
			[0, 1, 2].map(
				(k) => p[k]! + (side[k]! * s * wide) / 2 + (up[k]! * t * high) / 2
			) as unknown as V3;
		const four = [
			[1, 1],
			[-1, 1],
			[-1, -1],
			[1, -1]
		] as const;
		for (let i = 0; i < 4; i++) {
			const [[s0, t0], [s1, t1]] = [four[i]!, four[(i + 1) % 4]!];
			this.quad(at(a, s0, t0), at(a, s1, t1), at(b, s1, t1), at(b, s0, t0));
		}
		this.quad(at(a, -1, 1), at(a, 1, 1), at(a, 1, -1), at(a, -1, -1));
		return this.quad(at(b, 1, 1), at(b, -1, 1), at(b, -1, -1), at(b, 1, -1));
	}

	override geometry(): BufferGeometry {
		const g = new BufferGeometry();
		const paint = new Uint8Array(this.corners * 4);
		for (let i = 0; i < this.corners; i++) {
			// Colours are kept as roots: eight bits are too coarse for dark ones otherwise.
			for (let k = 0; k < 3; k++)
				paint[i * 4 + k] = Math.round(Math.sqrt(Math.min(this.c[i * 3 + k]!, 1)) * 255);
			paint[i * 4 + 3] = this.codes[i]!;
		}
		const n = Int8Array.from(this.n, (v) => Math.round(v * 127));
		g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
		g.setAttribute('normal', new Int8BufferAttribute(n, 3, true));
		g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
		g.setAttribute('paint', new BufferAttribute(paint, 4, true));
		g.setIndex(this.index);
		return g;
	}
}
