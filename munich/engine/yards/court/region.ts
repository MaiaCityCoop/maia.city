// The shape of one yard: which half-metre squares of it are open ground, how far each is from the
// next wall, what the map has paved there, and the walls that look into it. Pure sums, no three.js.
import { inBox, type Pt, WORLD } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import { outward } from '../../facades/bodies';
import type { House, Stretch } from '../../facades/houses';
import { type Front, frontsOf } from '../../facades/layout';
import { KINDS } from '../../ground/kinds';
import type { Opened, WayIn, Yard } from '../plan';

/** Metres along one side of a square of the yard's own map. */
export const CELL = 0.5;
/** A yard never has more squares than this: 12,000 m2. */
const MOST = 48000;
const TILE = 32;

const inside = (ring: readonly Stretch[], x: number, z: number) => {
	let hit = false;
	for (const { ax, az, bx, bz } of ring)
		if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
	return hit;
};
const into = (h: House, x: number, z: number) =>
	h.rings.reduce((hit, ring) => hit !== inside(ring, x, z), false);

/** All houses by the squares they touch. */
export class Town {
	private readonly tiles = new Map<number, House[]>();
	readonly by: ReadonlyMap<number, House>;

	constructor(houses: readonly House[]) {
		this.by = new Map(houses.map((h) => [h.i, h]));
		for (const h of houses) {
			if (h.bottom > 2) continue;
			let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
			for (const s of h.rings[0]!) {
				[x0, x1] = [Math.min(x0, s.ax), Math.max(x1, s.ax)];
				[z0, z1] = [Math.min(z0, s.az), Math.max(z1, s.az)];
			}
			for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++)
				for (let j = Math.floor(z0 / TILE); j <= Math.floor(z1 / TILE); j++) {
					const key = i * 4096 + j;
					const tile = this.tiles.get(key);
					if (tile) tile.push(h);
					else this.tiles.set(key, [h]);
				}
		}
	}

	near(x: number, z: number): readonly House[] {
		return this.tiles.get(Math.floor(x / TILE) * 4096 + Math.floor(z / TILE)) ?? [];
	}

	/** Whether a place lies in a house. */
	covered(x: number, z: number): boolean {
		return this.near(x, z).some((h) => into(h, x, z));
	}
}

/** What the map has paved: the baked triangles by the squares they touch. */
export class Paved {
	private readonly tiles = new Map<number, number[]>();
	constructor(private readonly arrays: Arrays) {
		const all = arrays.pieces as Int32Array;
		for (let p = 0; p < all.length; p += 9) {
			const [x0, z0, size] = [all[p + 2]!, all[p + 3]!, all[p + 4]!];
			for (let i = Math.floor(x0 / TILE); i * TILE < x0 + size; i++)
				for (let j = Math.floor(z0 / TILE); j * TILE < z0 + size; j++) {
					const key = i * 4096 + j;
					const tile = this.tiles.get(key);
					if (tile) tile.push(p);
					else this.tiles.set(key, [p]);
				}
		}
	}

	/** Writes the number of its kind plus one into every open square. */
	paint(m: { x0: number; z0: number; wide: number; high: number }, out: Uint8Array): void {
		const a = this.arrays as Record<string, ArrayLike<number>>;
		const pieces = new Set<number>();
		for (let x = m.x0; x < m.x0 + m.wide * CELL + TILE; x += TILE)
			for (let z = m.z0; z < m.z0 + m.high * CELL + TILE; z += TILE)
				for (const p of this.tiles.get(Math.floor(x / TILE) * 4096 + Math.floor(z / TILE)) ?? [])
					pieces.add(p);
		const w = (p: number, k: number) => a.pieces![p + k]!;
		for (const p of pieces) {
			const kind = a.kinds![p / 9]! + 1;
			const [x0, z0, size, v0, i0, n] = [w(p, 2), w(p, 3), w(p, 4), w(p, 5), w(p, 7), w(p, 8)];
			const at = (i: number): Pt => {
				const v = (v0 + a.index![i]!) * 2;
				return [
					(x0 + (a.xz![v]! / 65535) * size - m.x0) / CELL - 0.5,
					(z0 + (a.xz![v + 1]! / 65535) * size - m.z0) / CELL - 0.5
				];
			};
			for (let i = i0; i < i0 + n; i += 3) fill(at(i), at(i + 1), at(i + 2), m, out, kind);
		}
	}
}

function fill(
	a: Pt,
	b: Pt,
	c: Pt,
	{ wide, high }: { wide: number; high: number },
	out: Uint8Array,
	kind: number
) {
	const [x0, x1] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])];
	const [z0, z1] = [Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])];
	const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
	if (x1 < 0 || z1 < 0 || x0 > wide || z0 > high || !area) return;
	const side = (p: Pt, q: Pt, x: number, z: number) =>
		((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])) / area;
	for (let j = Math.max(Math.ceil(z0), 0); j <= Math.min(z1, high - 1); j++)
		for (let i = Math.max(Math.ceil(x0), 0); i <= Math.min(x1, wide - 1); i++)
			if (side(a, b, i, j) >= 0 && side(b, c, i, j) >= 0 && side(c, a, i, j) >= 0)
				out[j * wide + i] = kind;
}

/** A piece of wall that looks into the yard, in its house's own measure. */
export type Wall = {
	h: House;
	f: Front;
	s: Stretch;
	/** Out of the wall, and along it. */
	n: Pt;
	t: Pt;
	/** Metres along the front at which the stretch starts. */
	from: number;
	/** Parts of it, in metres along the stretch, where a gateway opens. */
	open: [number, number][];
};

export type Region = {
	yard: Yard;
	x0: number;
	z0: number;
	wide: number;
	high: number;
	/** Metres to the nearest wall per square, 0 outside of the yard. */
	far: Float32Array;
	/** The map's kind of paving plus one. */
	kind: Uint8Array;
	/** Squares where one walks from a gateway to the heart. */
	path: Uint8Array;
	/** Squares that the map's own sheds take. */
	shut: Uint8Array;
	/** The free spot nearest to the middle, where all paths meet. */
	heart: Pt;
	walls: Wall[];
	/** Where the gateways open into the yard, and the way each comes from. */
	mouths: { at: Pt; way: WayIn; inside: boolean }[];
	houses: House[];
};

export const cellAt = (r: Region, x: number, z: number): number => {
	const [i, j] = [Math.floor((x - r.x0) / CELL), Math.floor((z - r.z0) / CELL)];
	return i < 0 || j < 0 || i >= r.wide || j >= r.high ? -1 : j * r.wide + i;
};
export const isOpen = (r: Region, x: number, z: number): boolean =>
	(r.far[cellAt(r, x, z)] ?? 0) > 0;
export const kindOf = (r: Region, x: number, z: number): string =>
	KINDS[(r.kind[cellAt(r, x, z)] ?? 0) - 1]?.name ?? 'yard';

/** The open squares around a yard's middle, as a set of pairs. */
function flood(town: Town, { at, area }: Yard): Map<number, Pt> {
	const seen = new Map<number, Pt>();
	const most = Math.min((area / CELL ** 2) * 1.5 + 400, MOST);
	const [i0, j0] = [Math.floor(at[0] / CELL), Math.floor(at[1] / CELL)];
	const queue: Pt[] = [[i0, j0]];
	seen.set(i0 * 65536 + j0, [i0, j0]);
	for (let k = 0; k < queue.length && queue.length < most; k++) {
		const [i, j] = queue[k]!;
		for (const [di, dj] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1]
		] as const) {
			const key = (i + di) * 65536 + j + dj;
			const [x, z] = [(i + di + 0.5) * CELL, (j + dj + 0.5) * CELL];
			// Beyond the map's edge no house would ever stop it.
			if (seen.has(key) || !inBox(x, z, WORLD) || town.covered(x, z)) continue;
			const next: Pt = [i + di, j + dj];
			seen.set(key, next);
			queue.push(next);
		}
	}
	return seen;
}

/** Metres to the next wall, by two sweeps over the squares. */
function distances(far: Float32Array, wide: number, high: number): void {
	const [one, two] = [CELL, CELL * Math.SQRT2];
	const step = (k: number, near: number, by: number) => {
		far[k] = Math.min(far[k]!, (far[near] ?? 0) + by);
	};
	for (let j = 1; j < high - 1; j++)
		for (let i = 1; i < wide - 1; i++) {
			const k = j * wide + i;
			if (!far[k]) continue;
			step(k, k - 1, one);
			step(k, k - wide, one);
			step(k, k - wide - 1, two);
			step(k, k - wide + 1, two);
		}
	for (let j = high - 2; j > 0; j--)
		for (let i = wide - 2; i > 0; i--) {
			const k = j * wide + i;
			if (!far[k]) continue;
			step(k, k + 1, one);
			step(k, k + wide, one);
			step(k, k + wide + 1, two);
			step(k, k + wide - 1, two);
		}
}

/** The nearest square to the middle that no shed takes. */
function heartOf(r: Region): Pt {
	const [x, z] = r.yard.at;
	let [best, least]: [Pt, number] = [[x, z], Infinity];
	for (let k = 0; k < r.far.length; k++) {
		if (!(r.far[k]! >= 1) || r.shut[k]) continue;
		const at: Pt = [
			r.x0 + ((k % r.wide) + 0.5) * CELL,
			r.z0 + (Math.floor(k / r.wide) + 0.5) * CELL
		];
		const off = Math.hypot(at[0] - x, at[1] - z);
		if (off < least) [best, least] = [at, off];
	}
	return best;
}

/** From every gateway to the heart, as straight as the walls allow, and wide enough for two. */
function paths(r: Region): void {
	const { wide, far, path, shut } = r;
	const from = new Int32Array(far.length).fill(-1);
	const start = cellAt(r, ...r.heart);
	for (const room of [1.1, 0.5]) {
		from.fill(-1);
		from[start] = start;
		const queue = [start];
		for (let q = 0; q < queue.length; q++)
			for (const by of [1, -1, wide, -wide, wide + 1, wide - 1, -wide + 1, -wide - 1]) {
				const k = queue[q]! + by;
				if (from[k] !== -1 || shut[k] || !(far[k]! >= room)) continue;
				from[k] = queue[q]!;
				queue.push(k);
			}
		for (const { at, way, inside: end } of r.mouths) {
			const on = end ? 1 : -1;
			let k = -1;
			for (let d = 0.6; d < 4 && (k < 0 || from[k] === -1); d += 0.4)
				k = cellAt(r, at[0] + way.dir[0] * d * on, at[1] + way.dir[1] * d * on);
			for (; k >= 0 && from[k] !== -1 && from[k] !== k; k = from[k]!) widen(r, k, path);
		}
	}
	for (const { at } of r.mouths)
		for (let x = -3; x <= 3; x += CELL)
			for (let z = -3; z <= 3; z += CELL)
				if (Math.hypot(x, z) < 2.9) {
					const k = cellAt(r, at[0] + x, at[1] + z);
					if (k >= 0) path[k] = 1;
				}
}
const widen = ({ wide }: Region, k: number, path: Uint8Array) => {
	for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) path[k + i + j * wide] = 1;
};

function wallsOf(r: Region, mouths: ReadonlyMap<number, Opened[]>): Wall[] {
	return r.houses.flatMap((h) => {
		const flat = h.rings.flat();
		const holes = mouths.get(h.i) ?? [];
		return frontsOf(h).flatMap((f) => {
			let from = 0;
			return f.stretches.flatMap((s): Wall[] => {
				const start = from;
				from += s.length;
				const [nx, , nz] = outward(s);
				const [tx, tz] = [(s.bx - s.ax) / s.length, (s.bz - s.az) / s.length];
				const looks = [0.2, 0.5, 0.8].filter((k) =>
					isOpen(r, s.ax + tx * s.length * k + nx * 0.6, s.az + tz * s.length * k + nz * 0.6)
				);
				if (s.length < 0.8 || looks.length < 2) return [];
				const open = holes
					.filter((o) => flat[o.mouth.stretch]?.ax === s.ax && flat[o.mouth.stretch]?.az === s.az)
					.map(({ way, mouth }): [number, number] => [
						mouth.u - way.wide / 2 - 0.35,
						mouth.u + way.wide / 2 + 0.35
					]);
				return [{ h, f, s, n: [nx, nz], t: [tx, tz], from: start, open }];
			});
		});
	});
}

/** Everything about a yard that its walls and the map decide. */
export function regionOf(
	yard: Yard,
	town: Town,
	paved: Paved | null,
	ways: readonly WayIn[],
	mouths: ReadonlyMap<number, Opened[]>,
	taken: (x: number, z: number) => boolean = () => false
): Region {
	const cells = flood(town, yard);
	let [i0, i1, j0, j1] = [Infinity, -Infinity, Infinity, -Infinity];
	for (const [i, j] of cells.values()) {
		[i0, i1] = [Math.min(i0, i), Math.max(i1, i)];
		[j0, j1] = [Math.min(j0, j), Math.max(j1, j)];
	}
	const [wide, high] = [i1 - i0 + 5, j1 - j0 + 5];
	const [x0, z0] = [(i0 - 2) * CELL, (j0 - 2) * CELL];
	const far = new Float32Array(wide * high);
	const houses = new Set<House>();
	for (const [i, j] of cells.values()) far[(j - j0 + 2) * wide + i - i0 + 2] = 1e3;
	for (let x = x0; x < x0 + wide * CELL + 16; x += 16)
		for (let z = z0; z < z0 + high * CELL + 16; z += 16)
			for (const h of town.near(x, z)) houses.add(h);
	distances(far, wide, high);
	const kind = new Uint8Array(wide * high);
	paved?.paint({ x0, z0, wide, high }, kind);
	const path = new Uint8Array(wide * high);
	const r: Region = {
		yard,
		x0,
		z0,
		wide,
		high,
		far,
		kind,
		path,
		shut: Uint8Array.from(far, (d, k) =>
			d && taken(x0 + ((k % wide) + 0.5) * CELL, z0 + (Math.floor(k / wide) + 0.5) * CELL) ? 1 : 0
		),
		heart: yard.at,
		walls: [],
		mouths: [],
		houses: []
	};
	r.houses = [...houses];
	for (const way of ways) {
		if (way.yard === yard.id) r.mouths.push({ at: way.to, way, inside: true });
		if (way.parent === yard.id) r.mouths.push({ at: way.from, way, inside: false });
	}
	r.heart = heartOf(r);
	paths(r);
	r.walls = wallsOf(r, mouths);
	return r;
}
