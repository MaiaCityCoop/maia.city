// Soft clay for small things: boxes, tubes, rings and cloth in one geometry with a colour and a
// roughness for each corner. A corner may take the colour of the single thing (its `tint`), so one
// shape gives a red blanket here and a blue one there in the same draw call.
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';

export type V3 = readonly [number, number, number];
export type Coat = {
	/** Linear light. */
	colour: V3;
	rough: number;
	/** 0 keeps its own colour, 1 takes the whole colour of the thing. */
	tint: number;
};

const linear = (v: number) => (v / 255) ** 2.2;
export const coat = (hex: number, rough = 0.8, tint = 0): Coat => ({
	colour: [linear((hex >> 16) & 255), linear((hex >> 8) & 255), linear(hex & 255)],
	rough,
	tint
});

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

export class Form {
	private readonly at: number[] = [];
	private readonly up: number[] = [];
	private readonly paint: number[] = [];
	private readonly look: number[] = [];
	private frame = new Matrix4();
	private readonly v = new Vector3();

	get triangles(): number {
		return this.at.length / 9;
	}

	/** Makes something moved and turned: `turn` radians about y, `lean` about its own x axis. */
	put([x, y, z]: V3, turn: number, make: () => void, lean = 0, size = 1): this {
		const before = this.frame;
		const m = new Matrix4().makeRotationY(turn).setPosition(x, y, z);
		if (lean) m.multiply(new Matrix4().makeRotationX(lean));
		if (size !== 1) m.multiply(new Matrix4().makeScale(size, size, size));
		this.frame = before.clone().multiply(m);
		make();
		this.frame = before;
		return this;
	}

	corner(p: V3, n: V3, { colour, rough, tint }: Coat, shade = 1): void {
		this.v.set(p[0], p[1], p[2]).applyMatrix4(this.frame);
		this.at.push(this.v.x, this.v.y, this.v.z);
		this.v.set(n[0], n[1], n[2]).transformDirection(this.frame);
		this.up.push(this.v.x, this.v.y, this.v.z);
		this.paint.push(colour[0] * shade, colour[1] * shade, colour[2] * shade);
		this.look.push(rough, tint);
	}

	/** Four corners against the clock as seen from the front. */
	quad(a: V3, b: V3, c: V3, d: V3, how: Coat, shade = 1): this {
		const n = unit(cross(sub(b, a), sub(c, a)));
		for (const p of [a, b, c, a, c, d]) this.corner(p, n, how, shade);
		return this;
	}

	/** By the middle of its foot. */
	box([x, y, z]: V3, [w, h, d]: V3, how: Coat, open = ''): this {
		const [a, b, p, q, t] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h];
		const has = (side: string) => !open.includes(side);
		if (has('s')) this.quad([a, y, q], [b, y, q], [b, t, q], [a, t, q], how);
		if (has('n')) this.quad([b, y, p], [a, y, p], [a, t, p], [b, t, p], how);
		if (has('e')) this.quad([b, y, q], [b, y, p], [b, t, p], [b, t, q], how);
		if (has('w')) this.quad([a, y, p], [a, y, q], [a, t, q], [a, t, p], how);
		if (has('u')) this.quad([a, t, q], [b, t, q], [b, t, p], [a, t, p], how);
		if (has('d')) this.quad([a, y, p], [b, y, p], [b, y, q], [a, y, q], how, 0.6);
		return this;
	}

	/** A round bar along points; closed ones meet themselves again. */
	tube(points: readonly V3[], r: number, how: Coat, sides = 5, closed = false): this {
		const n = points.length;
		const rings = points.map((p, i) => {
			const before = points[closed ? (i + n - 1) % n : Math.max(i - 1, 0)]!;
			const after = points[closed ? (i + 1) % n : Math.min(i + 1, n - 1)]!;
			const way = unit(sub(after, before));
			const side = unit(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
			const over = cross(side, way);
			return Array.from({ length: sides }, (_, k) => {
				const a = (k / sides) * Math.PI * 2;
				const o: V3 = [0, 1, 2].map(
					(j) => side[j]! * Math.cos(a) + over[j]! * Math.sin(a)
				) as unknown as V3;
				return { p: [p[0] + o[0] * r, p[1] + o[1] * r, p[2] + o[2] * r] as V3, o };
			});
		});
		for (let i = 0; i < (closed ? n : n - 1); i++)
			for (let k = 0; k < sides; k++) {
				const [a, b] = [rings[i]![k]!, rings[(i + 1) % n]![k]!];
				const [c, d] = [rings[(i + 1) % n]![(k + 1) % sides]!, rings[i]![(k + 1) % sides]!];
				for (const { p, o } of [a, b, c, a, c, d]) this.corner(p, o, how);
			}
		return this;
	}

	/** A turned body: [radius, height] from foot to top. */
	turned(profile: readonly (readonly [number, number])[], how: Coat, sides = 12): this {
		for (let k = 0; k + 1 < profile.length; k++) {
			const [[r0, y0], [r1, y1]] = [profile[k]!, profile[k + 1]!];
			const slope = unit([y1 - y0, r0 - r1, 0]);
			for (let i = 0; i < sides; i++) {
				const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
				const at = (r: number, y: number, t: number): V3 => [Math.cos(t) * r, y, Math.sin(t) * r];
				const n = (t: number): V3 => [Math.cos(t) * slope[0], slope[1], Math.sin(t) * slope[0]];
				const four = [
					[at(r0, y0, a), n(a)],
					[at(r1, y1, a), n(a)],
					[at(r1, y1, b), n(b)],
					[at(r0, y0, b), n(b)]
				] as const;
				for (const q of [0, 1, 2, 0, 2, 3]) this.corner(four[q]![0], four[q]![1], how);
			}
		}
		return this;
	}

	/** A skin over a grid of u and v, 0 to 1: cloth, a cushion, a hull. Seen from both sides. */
	skin(
		cols: number,
		rows: number,
		at: (u: number, v: number) => V3,
		how: (u: number, v: number) => Coat,
		both = false
	): this {
		const e = 1e-3;
		const spot = (c: number, r: number) => {
			const [u, v] = [c / cols, r / rows];
			const n = unit(cross(sub(at(u, v + e), at(u, v - e)), sub(at(u + e, v), at(u - e, v))));
			return { p: at(u, v), n };
		};
		for (let r = 0; r < rows; r++)
			for (let c = 0; c < cols; c++) {
				const own = how((c + 0.5) / cols, (r + 0.5) / rows);
				const four = [spot(c, r), spot(c, r + 1), spot(c + 1, r + 1), spot(c + 1, r)];
				for (const q of [0, 1, 2, 0, 2, 3]) this.corner(four[q]!.p, four[q]!.n, own);
				if (!both) continue;
				for (const q of [0, 2, 1, 0, 3, 2]) {
					const { p, n } = four[q]!;
					this.corner(p, [-n[0], -n[1], -n[2]], own, 0.8);
				}
			}
		return this;
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		const set = (name: string, from: number[], size: number) =>
			g.setAttribute(name, new BufferAttribute(new Float32Array(from), size));
		set('position', this.at, 3);
		set('normal', this.up, 3);
		set('color', this.paint, 3);
		set('aLook', this.look, 2);
		g.computeBoundingSphere();
		return g;
	}
}

/** Points on a circle in the plane of x and y, for wheels and rings. */
export const hoop = (r: number, n: number, x = 0, y = 0, z = 0): V3[] =>
	Array.from({ length: n }, (_, i): V3 => {
		const a = (i / n) * Math.PI * 2;
		return [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
	});
