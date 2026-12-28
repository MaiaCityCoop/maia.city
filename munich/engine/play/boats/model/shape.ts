// Collects the faces of one model and hands them over as one geometry. A boat is drawn with one
// material, so every corner says what it is made of, how much sky it sees, and where on its board
// it lies: u in metres along the grain, v in metres across it.
//
// The frame is that of move/ride.ts: x to the left of the boat, y up from the calm water, z ahead.
import { BufferAttribute, BufferGeometry } from 'three';
import { made } from '../../../render/queue';
import { STUFF, type Stuff } from '../look/stuff';

export type V3 = readonly [number, number, number];
export type V2 = readonly [number, number];
type Corner = { p: V3; uv: V2; shade: number };
type Face = { c: [Corner, Corner, Corner]; stuff: number; n: V3; group: number };

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a: V3, b: V3, t: number): V3 => add(a, sub(b, a), t);
export const smooth = (a: number, b: number, v: number): number => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

export class Shape {
	readonly faces: Face[] = [];
	private stuff = 0;
	private group = 0;
	/** How much sky a corner sees, by its place: a model sets its own. */
	light: (p: V3) => number = () => 1;

	/** What the next faces are made of. */
	of(stuff: Stuff): this {
		this.stuff = STUFF[stuff];
		this.group++;
		return this;
	}

	/** A triangle, counter-clockwise as seen from outside. */
	tri(a: V3, b: V3, c: V3, ua: V2 = [0, 0], ub: V2 = [0, 0], uc: V2 = [0, 0]): this {
		const n = cross(sub(b, a), sub(c, a));
		if (Math.hypot(...n) < 1e-10) return this;
		const at = (p: V3, uv: V2): Corner => ({ p, uv, shade: this.light(p) });
		const { stuff, group } = this;
		this.faces.push({ c: [at(a, ua), at(b, ub), at(c, uc)], stuff, n, group });
		return this;
	}

	quad(a: V3, b: V3, c: V3, d: V3, uv: readonly [V2, V2, V2, V2] = FLAT): this {
		return this.tri(a, b, c, uv[0], uv[1], uv[2]).tri(a, c, d, uv[0], uv[2], uv[3]);
	}

	/** A skin over rows of points: they run ahead, one above the other, and one looks at the left
	 * side of it. uv is measured along the rows and across them. */
	skin(rows: readonly (readonly V3[])[], flip = false): this {
		const along = rows.map((row) => lengths(row));
		const up = rows[0]!.map((_, c) => lengths(rows.map((row) => row[c]!)));
		for (let r = 0; r + 1 < rows.length; r++)
			for (let c = 0; c + 1 < rows[r]!.length; c++) {
				const uv = (i: number, k: number): V2 => [along[i]![k]!, up[k]![i]!];
				const four = [rows[r]![c]!, rows[r]![c + 1]!, rows[r + 1]![c + 1]!, rows[r + 1]![c]!];
				const map = [uv(r, c), uv(r, c + 1), uv(r + 1, c + 1), uv(r + 1, c)];
				if (!flip) {
					four.reverse();
					map.reverse();
				}
				this.quad(...(four as [V3, V3, V3, V3]), map as unknown as readonly [V2, V2, V2, V2]);
			}
		return this;
	}

	/** A board: a middle, the ways along, across and up with half its size each. */
	board(at: V3, along: V3, across: V3, up: V3, round = 0): this {
		const [l, w, h] = [Math.hypot(...along), Math.hypot(...across), Math.hypot(...up)];
		const p = (a: number, b: number, c: number): V3 =>
			add(add(add(at, along, a), across, b), up, c);
		const k = Math.min(round / h, 0.9);
		const j = Math.min(round / w, 0.9);
		// The profile across: a box with its four long edges taken off.
		const ring: V2[] = round
			? [
					[-1, -1 + k],
					[-1 + j, -1],
					[1 - j, -1],
					[1, -1 + k],
					[1, 1 - k],
					[1 - j, 1],
					[-1 + j, 1],
					[-1, 1 - k]
				]
			: [
					[-1, -1],
					[1, -1],
					[1, 1],
					[-1, 1]
				];
		const n = ring.length;
		const hand = dot(cross(across, up), along) > 0;
		let v = 0;
		for (let i = 0; i < n; i++) {
			const [a, b] = [ring[i]!, ring[(i + 1) % n]!];
			const wide = Math.hypot((b[0] - a[0]) * w, (b[1] - a[1]) * h);
			const four: V3[] = [p(-1, ...a), p(-1, ...b), p(1, ...b), p(1, ...a)];
			const map: V2[] = [
				[-l, v],
				[-l, v + wide],
				[l, v + wide],
				[l, v]
			];
			if (!hand) {
				four.reverse();
				map.reverse();
			}
			this.quad(...(four as unknown as [V3, V3, V3, V3]), map as unknown as typeof FLAT);
			v += wide;
		}
		for (const end of [1, -1])
			for (let i = 1; i + 1 < n; i++) {
				const three = [ring[0]!, ring[i]!, ring[i + 1]!].map((q) => p(end, ...q));
				if (hand !== end > 0) three.reverse();
				this.tri(three[0]!, three[1]!, three[2]!, [0, 0], [0, 0.03], [0.03, 0.03]);
			}
		return this;
	}

	/** A round bar through points; several radii let it swell and taper. */
	tube(path: readonly V3[], r: number | readonly number[], sides = 8, ends = true): this {
		const rows = path.map((p, i): V3[] => {
			const way = unit(sub(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!));
			const side = unit(cross(way, Math.abs(way[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
			const top = cross(side, way);
			const thick = typeof r === 'number' ? r : r[Math.min(i, r.length - 1)]!;
			return Array.from({ length: sides + 1 }, (_, k): V3 => {
				const a = ((k % sides) / sides) * Math.PI * 2;
				return add(add(p, side, Math.cos(a) * thick), top, Math.sin(a) * thick);
			});
		});
		// Turned over: along the bar runs the grain.
		const turned = rows[0]!.map((_, k) => rows.map((row) => row[k]!));
		this.skin(turned, true);
		if (ends)
			for (const [row, back] of [
				[rows[0]!, true],
				[rows.at(-1)!, false]
			] as const)
				for (let k = 1; k + 1 < sides; k++) {
					const [a, b, c] = [row[0]!, row[k]!, row[k + 1]!];
					if (back) this.tri(a, b, c);
					else this.tri(a, c, b);
				}
		return this;
	}

	/** Adds the mirror image to the other side of the middle. */
	mirror(from = 0): this {
		const other = (p: V3): V3 => [-p[0], p[1], p[2]];
		for (const f of this.faces.slice(from)) {
			const [a, b, c] = f.c.map((k) => ({ ...k, p: other(k.p) })) as Face['c'];
			this.faces.push({ ...f, c: [a, c, b], n: [-f.n[0], f.n[1], f.n[2]], group: -f.group });
		}
		return this;
	}

	/** Adds everything in another shape, moved. */
	join(shape: Shape, move: (p: V3) => V3 = (p) => p): this {
		const first = ++this.group;
		for (const f of shape.faces) {
			const c = f.c.map((k) => ({ ...k, p: move(k.p) })) as Face['c'];
			const n = cross(sub(c[1].p, c[0].p), sub(c[2].p, c[0].p));
			this.faces.push({ ...f, c, n, group: first + Math.abs(f.group) });
			this.group = Math.max(this.group, first + Math.abs(f.group));
		}
		return this;
	}

	get triangles(): number {
		return this.faces.length;
	}

	/** The geometry: edges sharper than `crease` degrees stay sharp, all others are rounded. */
	build(crease = 35): BufferGeometry {
		return made(this.building(crease));
	}

	/** The same, so many faces at a time. */
	*building(crease = 35): Generator<void, BufferGeometry> {
		const limit = Math.cos((crease * Math.PI) / 180);
		const spots = new Map<number, Spot>();
		for (const [i, f] of this.faces.entries()) {
			if (i % LOT === LOT - 1) yield;
			const l = Math.hypot(...f.n);
			const own: V3 = [f.n[0] / l, f.n[1] / l, f.n[2] / l];
			for (const { p } of f.c) {
				const key = spotKey(p);
				let spot = spots.get(key);
				if (!spot) spots.set(key, (spot = { faces: [], units: [], made: [] }));
				spot.faces.push(f);
				spot.units.push(own);
			}
		}
		yield;
		const lists: number[][] = [[], [], [], []];
		const index: number[] = [];
		for (const [i, f] of this.faces.entries()) {
			if (i % LOT === LOT - 1) yield;
			const own = unit(f.n);
			for (const c of f.c) {
				const spot = spots.get(spotKey(c.p))!;
				let [x, y, z] = [0, 0, 0];
				for (let i = 0; i < spot.faces.length; i++) {
					const g = spot.faces[i]!;
					if (g.stuff !== f.stuff || dot(spot.units[i]!, own) <= limit) continue;
					x += g.n[0];
					y += g.n[1];
					z += g.n[2];
				}
				index.push(corner(lists, spot, f, c, unit([x, y, z])));
			}
		}
		yield;
		const g = new BufferGeometry();
		(['position', 'normal', 'uv', 'part'] as const).forEach((name, i) =>
			g.setAttribute(name, new BufferAttribute(new Float32Array(lists[i]!), i === 2 ? 2 : 3))
		);
		g.setIndex(new BufferAttribute(new Uint32Array(index), 1));
		return g;
	}
}

/** Faces after which a picture that is running may go on. */
const LOT = 600;
type Spot = { faces: Face[]; units: V3[]; made: number[] };
/** A number for every half millimetre within 32 metres. */
const spotKey = (p: V3): number =>
	(Math.round(p[0] * 2000) + 65536) * 2 ** 34 +
	(Math.round(p[1] * 2000) + 65536) * 2 ** 17 +
	Math.round(p[2] * 2000) +
	65536;

/** Every board gets a number of its own, which picks its piece of wood. */
const whose = (group: number): number => {
	const v = Math.sin(group * 12.9898) * 43758.5453;
	return Math.fround(v - Math.floor(v));
};

/** The number of a corner: one made before, if it is the same in everything. */
function corner(made: number[][], spot: Spot, f: Face, c: Corner, n: V3): number {
	const [position, normal, uv, part] = made as [number[], number[], number[], number[]];
	const own = whose(f.group);
	for (const id of spot.made)
		if (
			part[id * 3] === f.stuff &&
			part[id * 3 + 2] === own &&
			Math.abs(uv[id * 2]! - c.uv[0]) + Math.abs(uv[id * 2 + 1]! - c.uv[1]) < 1e-3 &&
			normal[id * 3]! * n[0] + normal[id * 3 + 1]! * n[1] + normal[id * 3 + 2]! * n[2] > 0.9998
		)
			return id;
	const id = part.length / 3;
	spot.made.push(id);
	position.push(...c.p);
	normal.push(...n);
	uv.push(...c.uv);
	part.push(f.stuff, c.shade, own);
	return id;
}

const FLAT: readonly [V2, V2, V2, V2] = [
	[0, 0],
	[0.05, 0],
	[0.05, 0.05],
	[0, 0.05]
];

function lengths(row: readonly V3[]): number[] {
	let sum = 0;
	return row.map((p, i) => (sum += i ? Math.hypot(...sub(p, row[i - 1]!)) : 0));
}
