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
const TILE = 32;
const STEP = 0.5;
const SIDE = TILE / STEP;
/** Points looked at around a point to find the border. */
const NEAR = REACH / STEP;
/** Tiles kept; a walker needs a few dozen, a look from the air a few hundred. */
const KEPT = 3000;
const WORDS = 9;
type Six = [number, number, number, number, number, number];
type Seven = [...Six, number];
/** The big machine drives the long way of the park. */
const WAY = 1.2;

const crown = (d: number, reach: number) => 0.8 * smooth(reach, reach * 0.35, d);
const key = (i: number, j: number) => (i + 512) * 1024 + j + 512;

/** Every triangle of grass, sorted into the tiles it touches. */
function lawns({ pieces, xz, index, kinds }: Record<string, ArrayLike<number>>) {
	const green = new Set([kindOf('grass'), kindOf('tramgrass')]);
	const out = new Map<number, number[]>();
	for (let p = 0; p < pieces!.length; p += WORDS) {
		if (!green.has(kinds![p / WORDS]!)) continue;
		const [zone, x0, z0, size, v0, i0, n] = [1, 2, 3, 4, 5, 7, 8].map(
			(k) => pieces![p + k]!
		) as Seven;
		// The centre exists twice; the one with kerbs is the one people walk on.
		if (zone !== 1 && inBox(x0 + size / 2, z0 + size / 2, CORE)) continue;
		for (let i = i0; i < i0 + n; i += 3) {
			const t = [0, 1, 2].flatMap((k) => {
				const v = (v0 + index![i + k]!) * 2;
				return [x0 + (xz![v]! / 65535) * size, z0 + (xz![v + 1]! / 65535) * size];
			}) as Six;
			const [low, high] = [Math.min, Math.max].map((of) => [
				Math.floor(of(t[0], t[2], t[4]) / TILE),
				Math.floor(of(t[1], t[3], t[5]) / TILE)
			]) as [[number, number], [number, number]];
			for (let b = low[1]; b <= high[1]; b++)
				for (let a = low[0]; a <= high[0]; a++) {
					const list = out.get(key(a, b));
					if (list) list.push(...t);
					else out.set(key(a, b), [...t]);
				}
		}
	}
	return out;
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

export function wideGreen(arrays: Arrays, trees: readonly Shade[] = []): GreenAt {
	const all = lawns(arrays as Record<string, ArrayLike<number>>);
	/** A tile's points; a number where all of them are the same, which most are. */
	const cover = kept((i, j): Uint8Array | number => {
		const list = all.get(key(i, j));
		if (!list) return 0;
		const tile = draw(list, i * TILE, j * TILE);
		const sum = tile.reduce((n, v) => n + v, 0);
		return sum === 0 ? 0 : sum === tile.length ? 1 : tile;
	});
	/** How much of a tile is grass: a park's meadow is grass all around, a verge is not. */
	const share = kept((i, j) => {
		const tile = cover(i, j);
		return typeof tile === 'number' ? tile : tile.reduce((n, v) => n + v, 0) / tile.length;
	});
	const point = (c: number, r: number): number => {
		const [i, j] = [Math.floor(c / SIDE), Math.floor(r / SIDE)];
		const tile = cover(i, j);
		return typeof tile === 'number' ? tile : tile[(r - j * SIDE) * SIDE + c - i * SIDE]!;
	};
	/** Metres from a point to the border, positive on the grass. */
	const edgeAt = (c: number, r: number): number => {
		const on = point(c, r);
		const [u, v] = [c - Math.floor(c / SIDE) * SIDE, r - Math.floor(r / SIDE) * SIDE];
		const deep = u >= NEAR && v >= NEAR && u < SIDE - NEAR && v < SIDE - NEAR;
		if (!deep || typeof cover(Math.floor(c / SIDE), Math.floor(r / SIDE)) !== 'number')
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
			for (let a = -1; a <= 1 && !any; a++) any = all.has(key(ti + a, tj + b));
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
