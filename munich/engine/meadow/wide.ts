// The green of the whole map, English Garden and river banks included, read from the ground as it
// is baked: every lawn is there as triangles. A tile is drawn into a small picture when somebody
// first asks about it, so a walk through the park never waits for the whole city.
//
//   const green = wideGreen(baked.ground.arrays, trees);
import { CORE, inBox } from '../../city/geo';
import type { Arrays } from '../../city/pack';
import { kindOf } from '../ground/kinds';
import { bare, type GreenAt, REACH } from './contract';
import { byTrunk, smooth, Spots } from './spots';
import type { Shade } from './city';

/** Metres a tile spans, and from point to point in it. */
export const TILE = 32;
const STEP = 0.5;
export const SIDE = TILE / STEP;
/** Points looked at around a point to find the border. */
const NEAR = REACH / STEP;
/** Tiles kept; a walker needs a few dozen, a look from the air a few hundred. */
const KEPT = 3000;
const WORDS = 9;
type Six = [number, number, number, number, number, number];
/** The big machine drives the long way of the park. */
const WAY = 1.2;

const crown = (d: number, reach: number) => 0.8 * smooth(reach, reach * 0.35, d);
export const key = (i: number, j: number): number => (i + 512) * 1024 + j + 512;

/** What lies in one tile: which of its points are grass, a bit for each, or a number where all of them
 * are the same, which most are; and how much of it is. */
export type Patch = { points: Uint8Array | number; share: number };
/** The tile in a column and a row, or nothing where no lawn comes near. */
export type Cover = (i: number, j: number) => Patch | undefined;

/** The points of a tile, one byte each, as they are kept. */
export function patchOf(points: Uint8Array): Patch {
	const share = points.reduce((n, v) => n + v, 0) / points.length;
	if (share === 0 || share === 1) return { points: share, share };
	const bits = new Uint8Array(points.length / 8);
	points.forEach((v, n) => (bits[n >> 3]! |= v << (n & 7)));
	return { points: bits, share };
}

/** Every triangle of grass, sorted into the tiles it touches. Most lie in several tiles and there
 * are half a million, so a tile keeps where they stand in the baked list, not their corners. */
class Lawns {
	/** Where the triangles of a tile begin, by its key; they end where the next tile's begin. */
	private readonly tiles = new Map<number, number>();
	private readonly from: Uint32Array;
	/** The piece a triangle belongs to, and its first corner in the list of corners. */
	private readonly of: Uint32Array;

	constructor(private readonly baked: Record<string, ArrayLike<number>>) {
		const many: number[] = [];
		this.each((k) => {
			const tile = this.tiles.get(k);
			if (tile === undefined) this.tiles.set(k, many.push(1) - 1);
			else many[tile]!++;
		});
		this.from = new Uint32Array(many.length + 1);
		for (const [i, n] of many.entries()) this.from[i + 1] = this.from[i]! + n;
		this.of = new Uint32Array(this.from[many.length]! * 2);
		const next = this.from.slice();
		this.each((k, p, i) => {
			const at = next[this.tiles.get(k)!]!++ * 2;
			this.of[at] = p;
			this.of[at + 1] = i;
		});
	}

	has(k: number): boolean {
		return this.tiles.has(k);
	}

	/** The corners of all triangles of a tile, six numbers each. */
	at(k: number): number[] {
		const tile = this.tiles.get(k);
		const out: number[] = [];
		if (tile === undefined) return out;
		for (let n = this.from[tile]!; n < this.from[tile + 1]!; n++)
			out.push(...this.corners(this.of[n * 2]!, this.of[n * 2 + 1]!));
		return out;
	}

	private corners(p: number, i: number): Six {
		const { pieces, xz, index } = this.baked;
		const [x0, z0, size, v0] = [pieces![p + 2]!, pieces![p + 3]!, pieces![p + 4]!, pieces![p + 5]!];
		const [a, b, c] = [v0 + index![i]!, v0 + index![i + 1]!, v0 + index![i + 2]!];
		const x = (v: number) => x0 + (xz![v * 2]! / 65535) * size;
		const z = (v: number) => z0 + (xz![v * 2 + 1]! / 65535) * size;
		return [x(a), z(a), x(b), z(b), x(c), z(c)];
	}

	/** Tells of every triangle in every tile it touches. */
	private each(tell: (k: number, p: number, i: number) => void): void {
		const { pieces, kinds } = this.baked;
		const green = new Set([kindOf('grass'), kindOf('tramgrass')]);
		for (let p = 0; p < pieces!.length; p += WORDS) {
			if (!green.has(kinds![p / WORDS]!)) continue;
			const half = pieces![p + 4]! / 2;
			// The centre exists twice; the one with kerbs is the one people walk on.
			if (pieces![p + 1] !== 1 && inBox(pieces![p + 2]! + half, pieces![p + 3]! + half, CORE))
				continue;
			const [i0, n] = [pieces![p + 7]!, pieces![p + 8]!];
			for (let i = i0; i < i0 + n; i += 3) {
				const t = this.corners(p, i);
				const low = (k: number) => Math.floor(Math.min(t[k]!, t[k + 2]!, t[k + 4]!) / TILE);
				const high = (k: number) => Math.floor(Math.max(t[k]!, t[k + 2]!, t[k + 4]!) / TILE);
				const [a1, b1] = [high(0), high(1)];
				for (let b = low(1); b <= b1; b++) for (let a = low(0); a <= a1; a++) tell(key(a, b), p, i);
			}
		}
	}
}

/** Marks the points of a tile that lie in one of its triangles. */
function draw(all: readonly number[], x0: number, z0: number): Uint8Array {
	const out = new Uint8Array(SIDE * SIDE);
	for (let t = 0; t < all.length; t += 6) {
		const [ax, az, bx, bz, cx, cz] = all.slice(t, t + 6) as Six;
		const turn = Math.sign((bx - ax) * (cz - az) - (bz - az) * (cx - ax));
		if (!turn) continue;
		const from = (v: number, zero: number) => Math.max(Math.ceil((v - zero) / STEP - 0.5), 0);
		const to = (v: number, zero: number) => Math.min(Math.floor((v - zero) / STEP - 0.5), SIDE - 1);
		const [r0, r1] = [from(Math.min(az, bz, cz), z0), to(Math.max(az, bz, cz), z0)];
		const [c0, c1] = [from(Math.min(ax, bx, cx), x0), to(Math.max(ax, bx, cx), x0)];
		for (let r = r0; r <= r1; r++)
			for (let c = c0; c <= c1; c++) {
				const [x, z] = [x0 + (c + 0.5) * STEP, z0 + (r + 0.5) * STEP];
				const in_ =
					((bx - ax) * (z - az) - (bz - az) * (x - ax)) * turn >= -1e-6 &&
					((cx - bx) * (z - bz) - (cz - bz) * (x - bx)) * turn >= -1e-6 &&
					((ax - cx) * (z - cz) - (az - cz) * (x - cx)) * turn >= -1e-6;
				if (in_) out[r * SIDE + c] = 1;
			}
	}
	return out;
}

/** Remembers what `make` made, and forgets the oldest when there are too many. */
function kept<T>(make: (i: number, j: number) => T): (i: number, j: number) => T {
	const all = new Map<number, T>();
	return (i, j) => {
		const k = key(i, j);
		const old = all.get(k);
		if (old !== undefined) return old;
		const made = make(i, j);
		if (all.size >= KEPT) all.delete(all.keys().next().value as number);
		all.set(k, made);
		return made;
	};
}

/** Steps to every point around a point, nearest first, and how many metres off a border there is. */
const AROUND = Array.from({ length: (2 * NEAR + 1) ** 2 }, (_, i) => {
	const [a, b] = [(i % (2 * NEAR + 1)) - NEAR, Math.floor(i / (2 * NEAR + 1)) - NEAR];
	return { a, b, far: (Math.hypot(a, b) - 0.5) * STEP };
})
	.filter(({ far }) => far > 0 && far < REACH)
	.sort((p, q) => p.far - q.far);
/** The same steps as a tile keeps its points, one after the other. */
const [WITHIN, FAR] = [
	Int32Array.from(AROUND, ({ a, b }) => b * SIDE + a),
	Float64Array.from(AROUND, ({ far }) => far)
];

/** Metres from a point to the border where the tile knows all points around it: a lawn is asked
 * hundreds of times in every frame. */
function edgeIn(tile: Uint8Array, n: number): number {
	const on = (tile[n >> 3]! >> (n & 7)) & 1;
	for (let k = 0; k < WITHIN.length; k++) {
		const m = n + WITHIN[k]!;
		if (((tile[m >> 3]! >> (m & 7)) & 1) !== on) return on ? FAR[k]! : -FAR[k]!;
	}
	return on ? REACH : -REACH;
}

/** The lawns of the baked ground, drawn tile by tile as they are asked for. */
export function coverOf(arrays: Arrays): Cover {
	const all = new Lawns(arrays as Record<string, ArrayLike<number>>);
	const made = kept((i, j) => patchOf(draw(all.at(key(i, j)), i * TILE, j * TILE)));
	return (i, j) => (all.has(key(i, j)) ? made(i, j) : undefined);
}

export const wideGreen = (arrays: Arrays, trees: readonly Shade[] = []): GreenAt =>
	greenIn(coverOf(arrays), trees);

/** The same out of any lawns. */
export function greenIn(cover: Cover, trees: readonly Shade[] = []): GreenAt {
	const share = (i: number, j: number) => cover(i, j)?.share ?? 0;
	const pointsOf = (i: number, j: number) => cover(i, j)?.points ?? 0;
	const point = (c: number, r: number): number => {
		const [i, j] = [Math.floor(c / SIDE), Math.floor(r / SIDE)];
		const tile = pointsOf(i, j);
		if (typeof tile === 'number') return tile;
		const n = (r - j * SIDE) * SIDE + c - i * SIDE;
		return (tile[n >> 3]! >> (n & 7)) & 1;
	};
	/** Metres from a point to the border, positive on the grass. */
	const edgeAt = (c: number, r: number): number => {
		const [i, j] = [Math.floor(c / SIDE), Math.floor(r / SIDE)];
		const [u, v] = [c - i * SIDE, r - j * SIDE];
		if (u >= NEAR && v >= NEAR && u < SIDE - NEAR && v < SIDE - NEAR) {
			const tile = pointsOf(i, j);
			if (typeof tile !== 'number') return edgeIn(tile, v * SIDE + u);
			return tile ? REACH : -REACH;
		}
		const on = point(c, r);
		for (const { a, b, far } of AROUND) if (point(c + a, r + b) !== on) return on ? far : -far;
		return on ? REACH : -REACH;
	};
	const even = (u: number, v: number, of: (i: number, j: number) => number): number => {
		const [i, j] = [Math.floor(u), Math.floor(v)];
		const [f, g] = [u - i, v - j];
		return (
			(of(i, j) * (1 - f) + of(i + 1, j) * f) * (1 - g) +
			(of(i, j + 1) * (1 - f) + of(i + 1, j + 1) * f) * g
		);
	};
	const trunks = new Spots(
		trees.map((t) => [t.x, t.z, t.tall * 0.013 + 0.1] as const),
		3
	);
	const crowns = new Spots(
		trees.map((t) => [t.x, t.z, t.wide / 2] as const),
		12
	);
	return (x, z, out) => {
		bare(out);
		const [ti, tj] = [Math.floor(x / TILE), Math.floor(z / TILE)];
		let any = false;
		for (let b = -1; b <= 1 && !any; b++)
			for (let a = -1; a <= 1 && !any; a++) any = !!cover(ti + a, tj + b);
		if (!any) return out;
		out.edge = even(x / STEP - 0.5, z / STEP - 0.5, edgeAt);
		if (out.edge <= -REACH) return out;
		const open = even(x / TILE - 0.5, z / TILE - 0.5, share);
		// Shoes and dogs keep to the border, here more and there less.
		const some =
			0.5 + 0.5 * Math.sin(x * 0.31 + 2 * Math.sin(z * 0.17)) * Math.sin(z * 0.27 + x * 0.05);
		out.wear = Math.max(0.4 * smooth(1, 0, out.edge) * some, trunks.most(x, z, byTrunk));
		out.shade = crowns.most(x, z, crown);
		// Wide open grass is a meadow that is cut a few times a year, a verge a lawn.
		out.meadow = smooth(0.7, 0.98, open) * smooth(0.3, 1.9, out.edge);
		out.mow = open > 0.9 && out.meadow < 0.5 && out.shade < 0.2 ? WAY : null;
		return out;
	};
}
