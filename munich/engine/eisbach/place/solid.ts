// Everything built by hand here, as triangles in one mesh: stone, concrete, timber, steel and the
// few things lying about. Every corner knows what it is made of, its colour, how much sky it sees
// and its own place in metres along the grain, from which the material draws joints and stains.
import { BufferAttribute, BufferGeometry } from 'three';
import { add, clamp, cross, noise, stored, unit, type V3 } from './dice';

export const STUFF = {
	...{ concrete: 0, stone: 1, timber: 2, kerb: 3, lath: 4, steel: 5 },
	...{ lime: 6, office: 7, plain: 8, gloss: 9, brick: 10, plaster: 11, grove: 12 },
	paving: 13
} as const;
export type Stuff = keyof typeof STUFF;
export type Paint = {
	stuff: Stuff;
	tint: number;
	/** 0 dry, 1 always wet from the spray. */
	wet?: number;
	/** Fixed share of light, for insides no crown knows about. */
	light?: number;
};
type Pair = readonly [number, number];
type Corner = { at: V3; normal: V3; grain: Pair };
export type Put = (p: V3) => V3;

/** A frame standing at a place, turned around the upright (0 looks north, clockwise). */
export const stand =
	(at: V3, turn: number, lean = 0): Put =>
	([x, y, z]) => {
		const [ly, lz] = [
			y * Math.cos(lean) - z * Math.sin(lean),
			y * Math.sin(lean) + z * Math.cos(lean)
		];
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		return [at[0] + x * c - lz * s, at[1] + ly, at[2] + x * s + lz * c];
	};

export class Solid {
	private readonly position: number[] = [];
	private readonly normal: number[] = [];
	private readonly tint: number[] = [];
	private readonly look: number[] = [];
	private readonly grain: number[] = [];
	private readonly index: number[] = [];
	private readonly lit: (number | undefined)[] = [];
	private part = 0;

	get triangles(): number {
		return this.index.length / 3;
	}

	corner({ at, normal, grain }: Corner, paint: Paint): number {
		this.position.push(...at);
		this.normal.push(...normal);
		this.tint.push(...stored(paint.tint));
		this.look.push(STUFF[paint.stuff], 255, clamp(paint.wet ?? 0) * 255, (this.part * 67) % 256);
		this.grain.push(...grain);
		this.lit.push(paint.light);
		return this.position.length / 3 - 1;
	}

	/** Anything drawn after this has another number of chance: another board, another stone. */
	next(): this {
		this.part++;
		return this;
	}

	face(a: number, b: number, c: number, d: number): void {
		this.index.push(a, b, c, a, c, d);
	}

	/** A flat piece, seen from the side where a, b, c, d run counter-clockwise; grain along a to b. */
	quad(a: V3, b: V3, c: V3, d: V3, paint: Paint, from: Pair = [0, 0]): void {
		const [u, v] = [add(b, a, -1), add(d, a, -1)];
		const normal = unit(cross(u, v));
		const [long, high] = [Math.hypot(...u), Math.hypot(...v)];
		const grains: Pair[] = [
			[from[0], from[1]],
			[from[0] + long, from[1]],
			[from[0] + long, from[1] + high],
			[from[0], from[1] + high]
		];
		const [i, j, k, l] = [a, b, c, d].map((at, n) =>
			this.corner({ at, normal, grain: grains[n]! }, paint)
		);
		this.face(i!, j!, k!, l!);
	}

	/** A box around the middle of its foot, its edges broken by `bevel`. Grain along x. */
	box(put: Put, [w, h, d]: V3, paint: Paint, bevel = 0.012): void {
		this.next();
		const at = (x: number, y: number, z: number): V3 => put([x * w, y * h, z * d]);
		const b = Math.min(bevel, w * 0.3, h * 0.3, d * 0.3);
		const [bx, by, bz] = [b / w, b / h, b / d];
		const [X, Y0, Y1, Z] = [0.5 - bx, by, 1 - by, 0.5 - bz];
		const q = (p: V3[]) => this.quad(p[0]!, p[1]!, p[2]!, p[3]!, paint);
		q([at(-X, Y0, 0.5), at(X, Y0, 0.5), at(X, Y1, 0.5), at(-X, Y1, 0.5)]);
		q([at(X, Y0, -0.5), at(-X, Y0, -0.5), at(-X, Y1, -0.5), at(X, Y1, -0.5)]);
		q([at(-X, 1, Z), at(X, 1, Z), at(X, 1, -Z), at(-X, 1, -Z)]);
		q([at(-X, 0, -Z), at(X, 0, -Z), at(X, 0, Z), at(-X, 0, Z)]);
		q([at(0.5, Y0, Z), at(0.5, Y0, -Z), at(0.5, Y1, -Z), at(0.5, Y1, Z)]);
		q([at(-0.5, Y0, -Z), at(-0.5, Y0, Z), at(-0.5, Y1, Z), at(-0.5, Y1, -Z)]);
		// The broken edges one sees: around the top and up the corners.
		q([at(-X, Y1, 0.5), at(X, Y1, 0.5), at(X, 1, Z), at(-X, 1, Z)]);
		q([at(X, Y1, -0.5), at(-X, Y1, -0.5), at(-X, 1, -Z), at(X, 1, -Z)]);
		q([at(0.5, Y1, Z), at(0.5, Y1, -Z), at(X, 1, -Z), at(X, 1, Z)]);
		q([at(-0.5, Y1, -Z), at(-0.5, Y1, Z), at(-X, 1, Z), at(-X, 1, -Z)]);
		q([at(X, Y0, 0.5), at(0.5, Y0, Z), at(0.5, Y1, Z), at(X, Y1, 0.5)]);
		q([at(-0.5, Y0, Z), at(-X, Y0, 0.5), at(-X, Y1, 0.5), at(-0.5, Y1, Z)]);
		q([at(0.5, Y0, -Z), at(X, Y0, -0.5), at(X, Y1, -0.5), at(0.5, Y1, -Z)]);
		q([at(-X, Y0, -0.5), at(-0.5, Y0, -Z), at(-0.5, Y1, -Z), at(-X, Y1, -0.5)]);
	}

	/** Pulls an outline along a line on the ground. The outline runs from the foot on the seen side
	 * upwards and over: [to the right of the way, up]. `worn` moves every point a little. */
	sweep(outline: readonly Pair[], path: readonly V3[], paint: Paint, worn = 0): void {
		this.next();
		let along = 0;
		const rings = path.map((p, i) => {
			const [q, o] = [path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!];
			const dir = unit([q[0] - o[0], 0, q[2] - o[2]]);
			const right: V3 = [-dir[2], 0, dir[0]];
			if (i) along += Math.hypot(p[0] - o[0], p[2] - o[2]);
			const line = outline.map(([out, up], k): V3 => {
				const w = worn && noise(along * 1.7 + k * 9.1, k * 3.7 + this.part) * 2 - 1;
				const chip = worn && noise(along * 5.3 + 40, k * 7.7 + this.part) > 0.86 ? worn * 1.4 : 0;
				return add(add(p, right, out + w * worn), [0, 1, 0], up - Math.abs(w) * worn * 0.6 - chip);
			});
			return { line, along, right };
		});
		let up = 0;
		for (let k = 1; k < outline.length; k++) {
			const [[a, b], [c, d]] = [outline[k - 1]!, outline[k]!];
			const high = Math.hypot(c - a, d - b);
			const from = this.position.length / 3;
			rings.forEach(({ line, along, right }) => {
				const normal: V3 = [
					(right[0] * (d - b)) / high,
					(a - c) / high,
					(right[2] * (d - b)) / high
				];
				this.corner({ at: line[k - 1]!, normal, grain: [along, up] }, paint);
				this.corner({ at: line[k]!, normal, grain: [along, up + high] }, paint);
			});
			for (let i = 1; i < rings.length; i++) {
				const at = from + i * 2;
				this.face(at - 2, at, at + 1, at - 1);
			}
			up += high;
		}
	}

	/** A round bar between two places. */
	rod(from: V3, to: V3, radius: number, paint: Paint, sides = 6): void {
		this.next();
		const dir = unit(add(to, from, -1));
		const side = unit(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
		const other = cross(side, dir);
		const long = Math.hypot(...add(to, from, -1));
		const first = this.position.length / 3;
		for (let s = 0; s <= sides; s++) {
			const a = (s / sides) * Math.PI * 2;
			const normal = add(add([0, 0, 0], side, Math.cos(a)), other, Math.sin(a));
			const v = a * radius;
			this.corner({ at: add(from, normal, radius), normal, grain: [0, v] }, paint);
			this.corner({ at: add(to, normal, radius), normal, grain: [long, v] }, paint);
			if (s) this.face(first + s * 2, first + s * 2 - 2, first + s * 2 - 1, first + s * 2 + 1);
		}
	}

	/** Something turned: pairs of radius and height around an axis that `put` sets up. */
	turned(put: Put, outline: readonly Pair[], paint: Paint, sides = 12): void {
		this.next();
		const first = this.position.length / 3;
		const origin = put([0, 0, 0]);
		outline.forEach(([r, y], i) => {
			const [p, q] = [outline[Math.max(i - 1, 0)]!, outline[Math.min(i + 1, outline.length - 1)]!];
			const [dr, dy] = [q[0] - p[0], q[1] - p[1]];
			for (let s = 0; s <= sides; s++) {
				const a = (s / sides) * Math.PI * 2;
				const [c, d] = [Math.cos(a), Math.sin(a)];
				const normal = unit(add(put([c * dy, -dr, d * dy]), origin, -1));
				const at = put([c * r, y, d * r]);
				this.corner({ at, normal, grain: [a * r, y] }, paint);
				if (!i || !s) continue;
				const k = first + i * (sides + 1) + s;
				this.face(k - sides - 1, k - sides - 2, k - 1, k);
			}
		});
	}

	/** `light` tells how much sky a place sees, asked once per corner. */
	geometry(light: (at: V3, normal: V3) => number): BufferGeometry {
		const n = this.position.length / 3;
		for (let i = 0; i < n; i++) {
			const at = this.position.slice(i * 3, i * 3 + 3) as V3;
			const normal = this.normal.slice(i * 3, i * 3 + 3) as V3;
			const seen = this.lit[i] ?? light(add(at, normal, 0.35), normal);
			this.look[i * 4 + 1] = Math.round(clamp(seen) * 255);
		}
		const g = new BufferGeometry();
		const bytes = new Int8Array(n * 4);
		for (let i = 0; i < n; i++)
			for (let k = 0; k < 3; k++) bytes[i * 4 + k] = Math.round(this.normal[i * 3 + k]! * 127);
		const tint = new Uint8Array(n * 4);
		for (let i = 0; i < n; i++) tint.set(this.tint.slice(i * 3, i * 3 + 3), i * 4);
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
		g.setAttribute('normal', new BufferAttribute(bytes, 4, true));
		g.setAttribute('tint', new BufferAttribute(tint, 4, true));
		g.setAttribute('look', new BufferAttribute(new Uint8Array(this.look), 4));
		g.setAttribute('grain', new BufferAttribute(new Float32Array(this.grain), 2));
		g.setIndex(new BufferAttribute(new Uint32Array(this.index), 1));
		return g;
	}
}
