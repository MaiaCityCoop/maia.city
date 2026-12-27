// The one shape a body is made of: corners with their skin's or cloth's place in a picture, the
// bones that move them and what they are made of. Everything is modelled standing upright, face to
// the north (-z), the right hand to the east (+x), arms hanging, in metres from the ground up.
import { BufferAttribute, BufferGeometry } from 'three';
import { mirrored, type Hold } from './bones';
import type { V3 } from './hand/measure';

/** What a corner is made of. The shader tells them apart by these numbers. */
export const STUFF = {
	skin: 0,
	nail: 1,
	coat: 2,
	trousers: 3,
	shirt: 4,
	shoe: 5,
	sole: 6,
	hair: 7,
	metal: 8,
	knit: 9,
	/** The face is only ever seen in a dark window. */
	face: 10
} as const;
export type Stuff = keyof typeof STUFF;

export type Corner = {
	p: V3;
	n: V3;
	uv: readonly [number, number];
	hold: Hold;
	/** Metres of flesh behind the skin; for cloth how deep in a fold it lies, 0 to 1. */
	deep: number;
};

export class Clay {
	readonly corners: (Corner & { stuff: number })[] = [];
	readonly index: number[] = [];

	get triangles(): number {
		return this.index.length / 3;
	}

	put(stuff: Stuff, corner: Corner): number {
		this.corners.push({ ...corner, stuff: STUFF[stuff] });
		return this.corners.length - 1;
	}

	/** A triangle that faces where its corners' normals point. */
	face(a: number, b: number, c: number): void {
		const [p, q, r] = [this.corners[a]!, this.corners[b]!, this.corners[c]!];
		const [ux, uy, uz] = [q.p[0] - p.p[0], q.p[1] - p.p[1], q.p[2] - p.p[2]];
		const [vx, vy, vz] = [r.p[0] - p.p[0], r.p[1] - p.p[1], r.p[2] - p.p[2]];
		const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
		if (Math.hypot(x, y, z) < 1e-12) return;
		const out =
			x * (p.n[0] + q.n[0] + r.n[0]) +
			y * (p.n[1] + q.n[1] + r.n[1]) +
			z * (p.n[2] + q.n[2] + r.n[2]);
		if (out > 0) this.index.push(a, b, c);
		else this.index.push(a, c, b);
	}

	/** A skin between rows of corners; -1 leaves a gap. */
	grid(rows: readonly (readonly number[])[]): void {
		for (let r = 1; r < rows.length; r++)
			for (let c = 1; c < rows[r]!.length; c++) {
				const [a, b] = [rows[r - 1]![c - 1]!, rows[r - 1]![c]!];
				const [d, e] = [rows[r]![c]!, rows[r]![c - 1]!];
				if (a < 0 || b < 0 || d < 0 || e < 0) continue;
				// The shorter way across a cell folds less.
				if (this.far(a, d) <= this.far(b, e)) {
					this.face(a, b, d);
					this.face(a, d, e);
				} else {
					this.face(a, b, e);
					this.face(b, d, e);
				}
			}
	}

	private far(a: number, b: number): number {
		const [p, q] = [this.corners[a]!.p, this.corners[b]!.p];
		return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
	}

	add(other: Clay): this {
		const from = this.corners.length;
		for (const c of other.corners) this.corners.push(c);
		for (const i of other.index) this.index.push(i + from);
		return this;
	}

	/** The same thing on the other side of the body. */
	twin(): Clay {
		const out = new Clay();
		for (const c of this.corners)
			out.corners.push({
				...c,
				p: [-c.p[0], c.p[1], c.p[2]],
				n: [-c.n[0], c.n[1], c.n[2]],
				hold: mirrored(c.hold)
			});
		for (let i = 0; i < this.index.length; i += 3)
			out.index.push(this.index[i]!, this.index[i + 2]!, this.index[i + 1]!);
		return out;
	}

	build(): BufferGeometry {
		const n = this.corners.length;
		const [p, nn] = [new Float32Array(n * 3), new Float32Array(n * 3)];
		const [uv, made] = [new Float32Array(n * 2), new Float32Array(n * 2)];
		const [bone, share] = [new Uint8Array(n * 4), new Float32Array(n * 4)];
		this.corners.forEach((c, i) => {
			p.set(c.p, i * 3);
			nn.set(c.n, i * 3);
			uv.set(c.uv, i * 2);
			made.set([c.stuff, c.deep], i * 2);
			let all = 0;
			for (const [, w] of c.hold) all += w;
			c.hold.forEach(([b, w], k) => {
				bone[i * 4 + k] = b;
				share[i * 4 + k] = w / all;
			});
		});
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(p, 3));
		g.setAttribute('normal', new BufferAttribute(nn, 3));
		g.setAttribute('uv', new BufferAttribute(uv, 2));
		g.setAttribute('made', new BufferAttribute(made, 2));
		g.setAttribute('skinIndex', new BufferAttribute(bone, 4));
		g.setAttribute('skinWeight', new BufferAttribute(share, 4));
		g.setIndex(this.index);
		return g;
	}
}

/** The four strongest of many bones. */
export function strongest(all: ArrayLike<number>, first = 0): Hold {
	const list: [number, number][] = [];
	for (let i = 0; i < all.length; i++) if (all[i]! > 0.004) list.push([first + i, all[i]!]);
	list.sort((a, b) => b[1] - a[1]);
	return list.length ? list.slice(0, 4) : [[first, 1]];
}
