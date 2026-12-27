// Grows a skin over a field: from the axis of a limb rays go out until they reach the surface. The
// points lie in rings, so the same skin serves near by with every ring and far away with every
// fourth. Each point knows its bones, where it lay in the standing body, and how open to the sky.
import type { Field } from './field';
import { B, type Bones, carry, FLOATS, uncarry, type V3 } from './skeleton';

/** Units of stored lengths in a metre, and how many plain models a body has. */
export const PER_METRE = 10000;
export const LODS = 3;
/** Bones that hold a point, and their shares, which make one. */
export type Hold = readonly (readonly [bone: number, share: number])[];
/** A ring in the standing body: its middle, the way of the axis and the way of angle 0. */
export type Ring = { at: V3; along?: V3; front?: V3; hold: Hold; most: number };

export type Grown = {
	count: number;
	place: Int16Array;
	normal: Int8Array;
	bones: Uint8Array;
	shares: Uint8Array;
	rest: Int16Array;
	/** Corners of the triangles, from the finest model to the plainest. */
	models: Uint32Array[];
};

const UP: V3 = [0, 1, 0];
const NORTH: V3 = [0, 0, -1];
const byte = (v: number, most: number) => Math.round(Math.min(Math.max(v, 0), 1) * most);
/** Where sleeve and trunk lie in each other, 0 to 1: there both must be exactly alike. */
export const shoulder = ([x, y]: V3): number => soft(1.24, 1.34, y) * soft(0.09, 0.14, Math.abs(x));
export const soft = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

type Point = { p: V3; n: V3; rest: V3; hold: Hold; paint: number; mark: number; crease: number };

export class Mesh {
	private readonly points: Point[] = [];
	private readonly faces: number[][] = Array.from({ length: LODS }, () => []);

	constructor(
		readonly bones: Bones,
		/** Everything that keeps light from the skin. */
		private readonly shade: Field
	) {}

	add(p: Point): number {
		return this.points.push(p) - 1;
	}
	face(lod: number, a: number, b: number, c: number): void {
		this.faces[lod]!.push(a, b, c);
	}

	/** Joins rings of `sides` points that begin at `first` to a skin, for models up to `last`. */
	weave(
		first: number,
		rings: number,
		sides: number,
		last = LODS - 1,
		closed = true,
		/** Rings a plainer model leaves out; a board keeps its outline longer than its roundness. */
		over = [1, 2, 4]
	): void {
		for (let lod = 0; lod <= last; lod++) {
			const step = 1 << lod;
			const rows: number[] = [];
			for (let r = 0; r < rings - 1; r += over[lod]!) rows.push(r);
			rows.push(rings - 1);
			for (let k = 0; k + 1 < rows.length; k++)
				for (let i = 0; i < (closed ? sides : sides - 1); i += step) {
					const j = closed ? (i + step) % sides : Math.min(i + step, sides - 1);
					const [a, b] = [first + rows[k]! * sides, first + rows[k + 1]! * sides];
					if (!this.same(a + i, a + j)) this.face(lod, a + i, b + j, a + j);
					if (!this.same(b + i, b + j)) this.face(lod, a + i, b + i, b + j);
				}
		}
	}
	private same(a: number, b: number): boolean {
		const [p, q] = [this.points[a]!.p, this.points[b]!.p];
		return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-5;
	}

	/** Where a point of the standing body is now, held by several bones. */
	carried(p: V3, hold: Hold): [number, number, number] {
		const out: [number, number, number] = [0, 0, 0];
		for (const [bone, share] of hold) {
			carry(this.bones, bone, p, spot);
			for (let r = 0; r < 3; r++) out[r]! += spot[r]! * share;
		}
		return out;
	}
	turned(v: V3, hold: Hold): [number, number, number] {
		const out: [number, number, number] = [0, 0, 0];
		for (const [bone, share] of hold) {
			const o = bone * FLOATS;
			for (let r = 0; r < 3; r++)
				out[r]! +=
					share *
					(this.bones[o + r]! * v[0] +
						this.bones[o + 3 + r]! * v[1] +
						this.bones[o + 6 + r]! * v[2]);
		}
		return unit(out);
	}
	restOf(p: V3, hold: Hold): [number, number, number] {
		const out: [number, number, number] = [0, 0, 0];
		for (const [bone, share] of hold) {
			uncarry(this.bones, bone, p, spot);
			for (let r = 0; r < 3; r++) out[r]! += spot[r]! * share;
		}
		return out;
	}

	/** A skin around an axis. `push` moves the surface out where cloth folds; `rehold` changes the
	 * bones of a point once it is known where it lies. */
	skin(
		field: Field,
		rings: readonly Ring[],
		sides: number,
		o: {
			paint: number;
			last?: number;
			dense?: number;
			crease?: (rest: V3) => number;
			push?: (rest: V3, angle: number) => number;
			rehold?: (rest: V3, hold: Hold) => Hold;
			mark?: number;
		}
	): number {
		const first = this.points.length;
		for (const ring of rings) {
			const c = this.carried(ring.at, ring.hold);
			const d = this.turned(ring.along ?? UP, ring.hold);
			let f = this.turned(ring.front ?? NORTH, ring.hold);
			const k = f[0] * d[0] + f[1] * d[1] + f[2] * d[2];
			f = unit([f[0] - k * d[0], f[1] - k * d[1], f[2] - k * d[2]]);
			const s = cross(f, d);
			for (let i = 0; i < sides; i++) {
				const t = (i / sides) * Math.PI * 2;
				const a = t - (o.dense ?? 0) * Math.sin(t);
				const [ca, sa] = [Math.cos(a), Math.sin(a)];
				const way: V3 = [f[0] * ca + s[0] * sa, f[1] * ca + s[1] * sa, f[2] * ca + s[2] * sa];
				let far = cast(field, c, way, ring.most);
				const at = (r: number): V3 => [c[0] + way[0] * r, c[1] + way[1] * r, c[2] + way[2] * r];
				if (o.push && far > 0) far += o.push(this.restOf(at(far), ring.hold), a);
				const p = at(far);
				if (far > 0) field.out(p[0], p[1], p[2], out);
				else [out[0], out[1], out[2]] = d;
				let hold = ring.hold;
				let rest = this.restOf(p, hold);
				if (o.rehold) {
					hold = o.rehold(rest, hold);
					rest = this.restOf(p, hold);
				}
				this.add({
					...{ p, n: [out[0]!, out[1]!, out[2]!], rest, hold, paint: o.paint },
					...{ mark: o.mark ?? 0, crease: o.crease?.(rest) ?? 0 }
				});
			}
		}
		this.weave(first, rings.length, sides, o.last);
		if (o.push) this.smooth(first, rings.length, sides);
		return first;
	}

	/** Normals from the rings themselves, for a skin with folds the field knows nothing of. */
	smooth(first: number, rings: number, sides: number): void {
		const at = (r: number, i: number) => this.points[first + r * sides + ((i + sides) % sides)]!.p;
		for (let r = 0; r < rings; r++)
			for (let i = 0; i < sides; i++) {
				const [a, b] = [at(r, i - 1), at(r, i + 1)];
				const [c, d] = [at(Math.max(r - 1, 0), i), at(Math.min(r + 1, rings - 1), i)];
				const n = cross(minus(d, c), minus(b, a));
				const point = this.points[first + r * sides + i]!;
				// In the crook of an arm rings cross; there the field knows better which way is out.
				const out = n[0] * point.n[0] + n[1] * point.n[1] + n[2] * point.n[2];
				if (out < 1e-9) continue;
				const [l, k] = [Math.hypot(...n), shoulder(point.rest)];
				point.n = unit([
					(n[0] / l) * (1 - k) + point.n[0] * k,
					(n[1] / l) * (1 - k) + point.n[1] * k,
					(n[2] / l) * (1 - k) + point.n[2] * k
				]);
			}
	}

	/** A round bar along places of the standing body, all held by one hold. */
	tube(
		path: readonly V3[],
		thick: readonly number[],
		o: {
			hold: Hold;
			paint: number;
			sides?: number;
			last?: number;
			mark?: number;
			flat?: number;
			/** Something that is only on one side, by step and direction: a nail. */
			crease?: (step: number, n: V3) => number;
		}
	): void {
		const sides = o.sides ?? 8;
		const first = this.points.length;
		const line = path.map((p) => this.carried(p, o.hold));
		let side: V3 = [0, 0, 0];
		line.forEach((p, i) => {
			const d = unit(minus(line[Math.min(i + 1, line.length - 1)]!, line[Math.max(i - 1, 0)]!));
			const from: V3 = i ? side : Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
			side = unit(cross(cross(d, from), d));
			const top = cross(side, d);
			for (let k = 0; k < sides; k++) {
				const a = (k / sides) * Math.PI * 2;
				const [c, s] = [Math.cos(a), Math.sin(a)];
				const n: V3 = [
					side[0] * c + top[0] * s,
					side[1] * c + top[1] * s,
					side[2] * c + top[2] * s
				];
				const r = thick[Math.min(i, thick.length - 1)]!;
				const f = o.flat ?? 1;
				const q: V3 = [
					p[0] + (side[0] * c * f + top[0] * s) * r,
					p[1] + (side[1] * c * f + top[1] * s) * r,
					p[2] + (side[2] * c * f + top[2] * s) * r
				];
				this.add({
					...{ p: q, n, rest: this.restOf(q, o.hold), hold: o.hold, paint: o.paint },
					mark: o.mark ?? (i / (line.length - 1)) * 100,
					crease: o.crease?.(i, n) ?? 0
				});
			}
		});
		// Rings run along the bar, so the skin is turned the other way round than one that climbs.
		this.weave(first, line.length, sides, o.last ?? 1);
	}

	/** Points told one by one in the standing body, already joined by `weave` or `face` later. */
	put(rest: V3, n: V3, hold: Hold, paint: number, mark = 0): number {
		const [p, way] = [this.carried(rest, hold), this.turned(n, hold)];
		return this.add({ p, n: way, rest, hold, paint, mark, crease: 0 });
	}
	/** A thin sheet of any outline, seen from both sides: a fin, a visor, a pocket. */
	sheet(edge: readonly V3[], hold: Hold, paint: number, last = 1, mark = 0): void {
		const n = unit(cross(minus(edge[1]!, edge[0]!), minus(edge.at(-1)!, edge[0]!)));
		for (const side of [1, -1]) {
			const way: V3 = [n[0] * side, n[1] * side, n[2] * side];
			const first = edge.map((p) => this.put(p, way, hold, paint, mark))[0]!;
			for (let lod = 0; lod <= last; lod++)
				for (let i = 1; i + 1 < edge.length; i++)
					this.face(lod, first, first + i + (side > 0 ? 0 : 1), first + i + (side > 0 ? 1 : 0));
		}
	}

	/** Light that reaches a point: how far the next skin is, a little way out from it. */
	private open(p: V3, n: V3): number {
		let shut = 0;
		for (const [h, w] of [
			[0.02, 0.22],
			[0.05, 0.3],
			[0.11, 0.33],
			[0.22, 0.3]
		] as const) {
			const near = this.shade.at(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h);
			shut += w * Math.min(Math.max((h - near) / h, 0), 1);
		}
		return Math.max(1 - shut, 0.12);
	}

	done(): Grown {
		const n = this.points.length;
		const g: Grown = {
			count: n,
			place: new Int16Array(n * 4),
			normal: new Int8Array(n * 4),
			bones: new Uint8Array(n * 4),
			shares: new Uint8Array(n * 4),
			rest: new Int16Array(n * 4),
			models: this.faces.map((f) => new Uint32Array(f))
		};
		this.points.forEach(({ p, n: way, rest, hold, paint, mark, crease }, i) => {
			const o = i * 4;
			for (let r = 0; r < 3; r++) {
				g.place[o + r] = Math.round(p[r]! * PER_METRE);
				g.rest[o + r] = Math.round(Math.min(Math.max(rest[r]!, -3.2), 3.2) * PER_METRE);
				g.normal[o + r] = Math.round(way[r]! * 127);
			}
			g.rest[o + 3] = Math.round(mark * 100);
			g.normal[o + 3] = byte(this.open(p, way), 127);
			const all = [...hold].sort((a, b) => b[1] - a[1]).slice(0, 3);
			const sum = all.reduce((s, [, w]) => s + w, 0) || 1;
			let left = 255;
			all.forEach(([bone, w], k) => {
				const share = k === all.length - 1 ? left : Math.min(byte(w / sum, 255), left);
				g.bones[o + k] = bone;
				g.shares[o + k] = share;
				left -= share;
			});
			g.bones[o + 3] = byte(crease, 255);
			g.shares[o + 3] = paint;
		});
		return g;
	}
}

const spot = [0, 0, 0];
const out = [0, 0, 0];
export const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export function unit(v: V3): [number, number, number] {
	const l = Math.hypot(v[0], v[1], v[2]) || 1;
	return [v[0] / l, v[1] / l, v[2] / l];
}

/** Metres from c along a way to where the field ends; 0 when c lies outside it already. */
function cast(field: Field, c: V3, way: V3, most: number): number {
	const at = (r: number) => field.at(c[0] + way[0] * r, c[1] + way[1] * r, c[2] + way[2] * r);
	let [near, inside] = [0, at(0)];
	if (inside >= 0) return 0;
	let [far, d] = [0, inside];
	while (d < 0) {
		[near, inside] = [far, d];
		far += Math.max(-d * 0.9, 0.002);
		if (far > most) return most;
		d = at(far);
	}
	// The surface lies between two steps; the slope says where.
	for (let i = 0; i < 2; i++) {
		const mid = near + ((far - near) * inside) / (inside - d);
		const e = at(mid);
		if (e < 0) [near, inside] = [mid, e];
		else [far, d] = [mid, e];
	}
	return near + ((far - near) * inside) / (inside - d);
}

/** The one bone of the thing in the hands, and that of the head. */
export const THING: Hold = [[B.thing, 1]];
export const HEAD: Hold = [[B.head, 1]];
