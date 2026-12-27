// A small kit to build furniture, glasses and walls from: boards with broken edges, tubes, turned
// bodies. Every corner carries its uv in metres, so photographed wood lies on it in real size, and
// a tint that also holds the shade a joint keeps at any hour.
import { BufferGeometry, Float32BufferAttribute, type Matrix4, Vector3 } from 'three';

export type V3 = readonly [number, number, number];
export type V2 = readonly [number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const unit = (a: V3): V3 => {
	const l = Math.hypot(a[0], a[1], a[2]) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

export class Mould {
	readonly p: number[] = [];
	readonly n: number[] = [];
	readonly uv: number[] = [];
	readonly c: number[] = [];
	readonly index: number[] = [];
	tint: V3 = [1, 1, 1];
	/** Moves the wood's picture, so no two boards show the same knots. */
	shift: V2 = [0, 0];

	get corners(): number {
		return this.p.length / 3;
	}

	corner(p: V3, n: V3, uv: V2, shade = 1): number {
		this.p.push(p[0], p[1], p[2]);
		this.n.push(n[0], n[1], n[2]);
		this.uv.push(uv[0] + this.shift[0], uv[1] + this.shift[1]);
		this.c.push(this.tint[0] * shade, this.tint[1] * shade, this.tint[2] * shade);
		return this.corners - 1;
	}

	/** Four corners seen counter-clockwise; uv runs along the first side and up the last. */
	quad(a: V3, b: V3, c: V3, d: V3, shades: readonly number[] = [1, 1, 1, 1]): this {
		const n = unit(cross(sub(b, a), sub(d, a)));
		const [w, h] = [Math.hypot(...sub(b, a)), Math.hypot(...sub(d, a))];
		const i = this.corner(a, n, [0, 0], shades[0]);
		this.corner(b, n, [w, 0], shades[1]);
		this.corner(c, n, [w, h], shades[2]);
		this.corner(d, n, [0, h], shades[3]);
		this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
		return this;
	}

	tri(a: V3, b: V3, c: V3): this {
		const n = unit(cross(sub(b, a), sub(c, a)));
		const at = this.corner(a, n, [0, 0]);
		this.corner(b, n, [Math.hypot(...sub(b, a)), 0]);
		this.corner(c, n, [0, Math.hypot(...sub(c, a))]);
		this.index.push(at, at + 1, at + 2);
		return this;
	}

	/** A plain box, its middle at `at`, turned about the upright axis. */
	box(at: V3, [w, h, d]: V3, turn = 0): this {
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		const q = (x: number, y: number, z: number): V3 => [
			at[0] + (x * w * c + z * d * s) / 2,
			at[1] + (y * h) / 2,
			at[2] + (-x * w * s + z * d * c) / 2
		];
		this.quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1));
		this.quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1));
		this.quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1));
		this.quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1));
		this.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1));
		return this.quad(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1));
	}

	/**
	 * A board along x with broken edges, which is what makes wood catch the light: `edge` metres
	 * are taken off all four long corners. The grain (v) runs along it.
	 */
	board(at: V3, long: number, high: number, wide: number, edge = 0.005): this {
		const [h, w, x] = [high / 2, wide / 2, long / 2];
		const ring: V2[] = [
			[-w + edge, -h],
			[-w, -h + edge],
			[-w, h - edge],
			[-w + edge, h],
			[w - edge, h],
			[w, h - edge],
			[w, -h + edge],
			[w - edge, -h]
		];
		let around = 0;
		for (let i = 0; i < 8; i++) {
			const [a, b] = [ring[i]!, ring[(i + 1) % 8]!];
			const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
			// Outward of the ring, which runs from under the back edge up and over to the front.
			const n: V3 = [0, (b[0] - a[0]) / size, -(b[1] - a[1]) / size];
			const k = this.corners;
			for (const [end, p, u] of [
				[-x, a, around],
				[x, a, around],
				[x, b, around + size],
				[-x, b, around + size]
			] as const)
				this.corner([at[0] + end, at[1] + p[1], at[2] + p[0]], n, [u, end]);
			this.index.push(k, k + 2, k + 1, k, k + 3, k + 2);
			around += size;
		}
		for (const s of [-1, 1]) {
			const k = this.corners;
			// End grain drinks more and is darker.
			for (const [z, y] of ring)
				this.corner([at[0] + s * x, at[1] + y, at[2] + z], [s, 0, 0], [z, y], 0.72);
			for (let i = 1; i < 7; i++)
				if (s < 0) this.index.push(k, k + i + 1, k + i);
				else this.index.push(k, k + i, k + i + 1);
		}
		return this;
	}

	/**
	 * A table's top: one slab with round corners and broken edges, its long side along x. The uv
	 * runs across it first, so the grain lies lengthwise.
	 */
	slab([x, y, z]: V3, long: number, high: number, wide: number, round: number, edge = 0.004): this {
		const line: V2[] = [];
		for (const [sx, sz, from] of [
			[1, 1, 0],
			[-1, 1, 1],
			[-1, -1, 2],
			[1, -1, 3]
		] as const)
			for (let i = 0; i <= 4; i++) {
				const a = (from + i / 4) * (Math.PI / 2);
				const [cx, cz] = [sx * (long / 2 - round), sz * (wide / 2 - round)];
				line.push([cx + Math.cos(a) * round, cz + Math.sin(a) * round]);
			}
		const n = line.length;
		const layer = (inward: number, up: number, tilt: number, shade: number) => {
			const first = this.corners;
			line.forEach(([px, pz], i) => {
				const [a, b] = [line[(i + n - 1) % n]!, line[(i + 1) % n]!];
				const out = unit([b[1] - a[1], 0, a[0] - b[0]]);
				const at: V3 = [x + px - out[0] * inward, y + up, z + pz - out[2] * inward];
				const flat = Math.sqrt(1 - tilt * tilt);
				this.corner(at, [out[0] * flat, tilt, out[2] * flat], [wide / 2 + pz, px], shade);
			});
			return first;
		};
		const cap = (first: number, up: boolean) => {
			for (let i = 1; i + 1 < n; i++)
				this.index.push(first, ...(up ? [first + i + 1, first + i] : [first + i, first + i + 1]));
		};
		const belt = (low: number, top: number) => {
			for (let i = 0; i < n; i++) {
				const j = (i + 1) % n;
				this.index.push(low + i, top + i, top + j, low + i, top + j, low + j);
			}
		};
		const h = high / 2;
		cap(layer(edge, h, 1, 1), true);
		cap(layer(0, -h, -1, 0.6), false);
		belt(layer(0, -h, 0, 0.8), layer(0, h - edge, 0, 1));
		belt(layer(0, h - edge, 0.7, 1), layer(edge, h, 0.7, 1));
		return this;
	}

	/** A bar through points; `r` may change along it. */
	tube(path: readonly V3[], r: number | readonly number[], sides = 6): this {
		const first = this.corners;
		let along = 0;
		let held: V3 | undefined;
		path.forEach((p, i) => {
			const [before, after] = [path[Math.max(i - 1, 0)]!, path[Math.min(i + 1, path.length - 1)]!];
			const way = unit(sub(after, before));
			// Every ring starts from the one before it, or the skin would twist where the bar bends.
			const about: V3 = Math.abs(way[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
			const side = unit(cross(way, held ? cross(held, way) : about));
			held = side;
			const top = cross(side, way);
			const thick = typeof r === 'number' ? r : r[Math.min(i, r.length - 1)]!;
			if (i) along += Math.hypot(...sub(p, before));
			for (let k = 0; k <= sides; k++) {
				const a = (k / sides) * Math.PI * 2;
				const n: V3 = [0, 1, 2].map(
					(j) => side[j]! * Math.cos(a) + top[j]! * Math.sin(a)
				) as unknown as V3;
				this.corner([p[0] + n[0] * thick, p[1] + n[1] * thick, p[2] + n[2] * thick], n, [
					(k / sides) * thick * 6.28,
					along
				]);
			}
		});
		const across = sides + 1;
		for (let i = 0; i + 1 < path.length; i++)
			for (let k = 0; k < sides; k++) {
				const a = first + i * across + k;
				this.index.push(a, a + across, a + across + 1, a, a + across + 1, a + 1);
			}
		return this;
	}

	/** A body turned about an upright axis: radius and height from the foot up; sharp where told. */
	turned(at: V3, profile: readonly V2[], sides = 12, sharp = false): this {
		const rows: [V2, V2][] = [];
		const slope = (a: V2, b: V2): V2 => {
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
		};
		profile.forEach((p, i) => {
			const into = i ? slope(profile[i - 1]!, p) : undefined;
			const out = i + 1 < profile.length ? slope(p, profile[i + 1]!) : undefined;
			if (sharp && into && out) rows.push([p, into], [p, out]);
			else {
				const [a, b] = [into ?? out!, out ?? into!];
				const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
				rows.push([p, [(a[0] + b[0]) / l, (a[1] + b[1]) / l]]);
			}
		});
		const first = this.corners;
		for (const [[r, y], [nx, ny]] of rows)
			for (let k = 0; k <= sides; k++) {
				const a = (k / sides) * Math.PI * 2;
				const [c, s] = [Math.cos(a), Math.sin(a)];
				this.corner(
					[at[0] + c * r, at[1] + y, at[2] + s * r],
					[c * nx, ny, s * nx],
					[(k / sides) * 6.28 * Math.max(r, 0.02), y]
				);
			}
		const across = sides + 1;
		for (let i = 0; i + 1 < rows.length; i++) {
			if (sharp && rows[i]![0] === rows[i + 1]![0]) continue;
			for (let k = 0; k < sides; k++) {
				const a = first + i * across + k;
				this.index.push(a, a + across, a + across + 1, a, a + across + 1, a + 1);
			}
		}
		return this;
	}

	/** Copies another mould in, moved by a matrix. */
	join(other: Mould, by: Matrix4): this {
		const first = this.corners;
		const [p, n] = [new Vector3(), new Vector3()];
		for (let i = 0; i < other.corners; i++) {
			p.fromArray(other.p, i * 3).applyMatrix4(by);
			n.fromArray(other.n, i * 3).transformDirection(by);
			this.p.push(p.x, p.y, p.z);
			this.n.push(n.x, n.y, n.z);
		}
		this.uv.push(...other.uv);
		this.c.push(...other.c);
		for (const i of other.index) this.index.push(i + first);
		return this;
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
		g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
		g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
		g.setAttribute('color', new Float32BufferAttribute(this.c, 3));
		g.setIndex(this.index);
		return g;
	}
}
