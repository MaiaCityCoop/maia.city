// A small kit for making things out of rings, boxes and tubes. A shape is a plain list of triangles
// with a normal, a paint and the bones that move each corner; it becomes one piece of the library.
export type V3 = readonly [number, number, number];
/** The two bones that hold a corner and the share of the second. */
export type Hold = readonly [number, number, number];
/** Corners of one ring, in order around it. */
export type Ring = {
	points: V3[];
	paint?: number;
	hold?: Hold;
	shade?: number;
	/** What each point brings of its own, if it does not share that of the ring. */
	normals?: V3[];
	holds?: Hold[];
	shades?: number[];
	marks?: number[];
};

/** `mark` goes along with the paint, 0 to 0.48: what the shader should know of this one corner. */
type Corner = {
	p: V3;
	n: V3;
	paint: number;
	hold: Hold;
	shade: number;
	mark?: number;
	/** Of measured skin (measured/skin.ts): two fields from 0 to 1, as vLock.xy in the shader. */
	told?: readonly [number, number];
};

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const unit = (a: V3): V3 => {
	const size = Math.hypot(...a) || 1;
	return [a[0] / size, a[1] / size, a[2] / size];
};
const STILL: Hold = [0, 0, 0];

/** An oval ring lying flat: `square` above 2 makes it boxier. It starts at the back, seen from above. */
export function oval(
	centre: V3,
	rx: number,
	rz: number,
	segments: number,
	square = 2.2,
	turn = 0
): V3[] {
	return Array.from({ length: segments }, (_, i): V3 => {
		const a = (i / segments) * Math.PI * 2 + turn;
		const [c, s] = [Math.cos(a), Math.sin(a)];
		const r = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
		return [centre[0] + s * r * rx, centre[1], centre[2] + c * r * rz];
	});
}

export class Shape {
	readonly corners: Corner[] = [];
	paint = 0;
	mark = 0;
	hold: Hold = STILL;

	get triangles(): number {
		return this.corners.length / 3;
	}

	with(paint: number, hold: Hold = this.hold): this {
		this.paint = paint;
		this.hold = hold;
		return this;
	}

	/** The mark every corner gets from here on. */
	marked(mark: number): this {
		this.mark = mark;
		return this;
	}

	private corner(p: V3, n: V3, ring?: Ring, i = 0): Corner {
		return {
			p,
			n,
			paint: ring?.paint ?? this.paint,
			hold: ring?.holds?.[i] ?? ring?.hold ?? this.hold,
			shade: ring?.shades?.[i] ?? ring?.shade ?? 1,
			mark: ring?.marks?.[i] ?? this.mark
		};
	}

	/** Three corners in the order that faces them outward, each with its own normal or a flat one. */
	face(a: V3, b: V3, c: V3): this {
		const n = unit(cross(sub(b, a), sub(c, a)));
		this.corners.push(this.corner(a, n), this.corner(b, n), this.corner(c, n));
		return this;
	}

	quad(a: V3, b: V3, c: V3, d: V3): this {
		return this.face(a, b, c).face(a, c, d);
	}

	/** A flat many-sided cap over a ring. */
	cap(ring: Ring, up: boolean): this {
		const { points } = ring;
		const n = unit(cross(sub(points[1]!, points[0]!), sub(points[2]!, points[0]!)));
		const facing: V3 = up === n[1] > 0 || Math.abs(n[1]) < 0.01 ? n : [-n[0], -n[1], -n[2]];
		for (let i = 1; i + 1 < points.length; i++) {
			const three = [points[0]!, points[i]!, points[i + 1]!];
			if (facing[1] * n[1] + facing[0] * n[0] + facing[2] * n[2] < 0) three.reverse();
			this.corners.push(...three.map((p) => this.corner(p, facing, ring)));
		}
		return this;
	}

	/**
	 * A skin over rings of equally many points, from the lowest up. Rings run counter-clockwise seen
	 * from where the skin goes. `closed` false leaves the seam open, for a visor or a collar.
	 */
	/** `isShort` cuts every square along its shorter way: for rings that lie askew. */
	loft(rings: Ring[], closed = true, isShort = false): this {
		const across = rings[0]!.points.length;
		const at = (r: number, i: number): V3 => rings[r]!.points[(i + across) % across]!;
		const normal = (r: number, i: number): V3 => {
			const [low, high] = [Math.max(r - 1, 0), Math.min(r + 1, rings.length - 1)];
			const [p, q] = closed ? [i - 1, i + 1] : [Math.max(i - 1, 0), Math.min(i + 1, across - 1)];
			let around = sub(at(r, q), at(r, p));
			// Where a ring closes to a point its neighbour knows which way is out.
			if (Math.hypot(...around) < 1e-4) around = sub(at(r ? r - 1 : 1, q), at(r ? r - 1 : 1, p));
			return unit(cross(around, sub(at(high, i), at(low, i))));
		};
		const normals = rings.map((ring, r) => ring.normals ?? ring.points.map((_, i) => normal(r, i)));
		const put = (r: number, i: number) => {
			const k = (i + across) % across;
			this.corners.push(this.corner(at(r, i), normals[r]![k]!, rings[r]!, k));
		};
		for (let r = 0; r + 1 < rings.length; r++)
			for (let i = 0; i < (closed ? across : across - 1); i++) {
				const flat = (k: number) => Math.hypot(...sub(at(k, i), at(k, i + 1))) < 1e-4;
				const long = (k: number) => Math.hypot(...sub(at(r, i + k), at(r + 1, i + 1 - k)));
				if (isShort && !flat(r) && !flat(r + 1) && long(1) < long(0)) {
					put(r, i);
					put(r, i + 1);
					put(r + 1, i);
					put(r, i + 1);
					put(r + 1, i + 1);
					put(r + 1, i);
					continue;
				}
				if (!flat(r)) {
					put(r, i);
					put(r, i + 1);
					put(r + 1, i + 1);
				}
				if (!flat(r + 1)) {
					put(r, i);
					put(r + 1, i + 1);
					put(r + 1, i);
				}
			}
		return this;
	}

	box(centre: V3, size: V3, turn = 0): this {
		const [w, h, d] = [size[0] / 2, size[1] / 2, size[2] / 2];
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		const p = (x: number, y: number, z: number): V3 => [
			centre[0] + x * w * c + z * d * s,
			centre[1] + y * h,
			centre[2] - x * w * s + z * d * c
		];
		this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1));
		this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1));
		this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1));
		this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1));
		this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1));
		return this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1));
	}

	/** A round bar through points, `r` thick; several radii make it taper. */
	tube(path: readonly V3[], r: number | readonly number[], sides = 5, ends = true): this {
		const rings = path.map((p, i): Ring => {
			const way = unit(sub(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!));
			const side = unit(cross(way, Math.abs(way[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
			const top = cross(side, way);
			const thick = typeof r === 'number' ? r : r[Math.min(i, r.length - 1)]!;
			const points = Array.from({ length: sides }, (_, k): V3 => {
				const a = (k / sides) * Math.PI * 2;
				const [c, s] = [Math.cos(a) * thick, Math.sin(a) * thick];
				return add(p, [
					side[0] * c + top[0] * s,
					side[1] * c + top[1] * s,
					side[2] * c + top[2] * s
				]);
			});
			return { points: points.reverse() };
		});
		if (ends) {
			const tip = (at: number): Ring => ({ points: Array(sides).fill(path.at(at)!) });
			rings.unshift(tip(0));
			rings.push(tip(-1));
		}
		return this.loft(rings);
	}

	/** A body turned on an upright axis: pairs of radius and height from the ground up. */
	turned(at: V3, profile: readonly (readonly [number, number])[], sides = 10): this {
		return this.loft(
			profile.map(([r, y]) => ({ points: oval([at[0], at[1] + y, at[2]], r, r, sides, 2) }))
		);
	}

	/** A flat ring standing upright: a wheel seen from the side, its axle along x. */
	wheel(at: V3, r: number, thick: number, sides = 12): this {
		const ring = (k: number): V3 => {
			const a = (k / sides) * Math.PI * 2;
			return [at[0], at[1] + Math.sin(a) * r, at[2] + Math.cos(a) * r];
		};
		return this.tube(
			Array.from({ length: sides + 1 }, (_, k) => ring(k)),
			thick,
			4,
			false
		);
	}

	/** Copies another shape in, moved, turned about the upright axis and scaled. */
	join(other: Shape, at: V3 = [0, 0, 0], turn = 0, scale = 1): this {
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		const spin = (v: V3, k: number): V3 => [
			(v[0] * c + v[2] * s) * k,
			v[1] * k,
			(-v[0] * s + v[2] * c) * k
		];
		for (const corner of other.corners)
			this.corners.push({ ...corner, p: add(spin(corner.p, scale), at), n: spin(corner.n, 1) });
		return this;
	}
}
