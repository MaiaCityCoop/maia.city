// Everything that stands still and lets nobody through: houses as upright prisms, the masonry over
// an archway, tree trunks and lamp posts. Two questions only: push a standing body out, push a
// ball out. Both are asked many times a frame and make no garbage.
import type { Ring } from '../../city/outlines';
import { type Block, type Body, isPost, type Post } from '../body';
import { made } from '../render/queue';
import { Grid } from './grid';

export type { Block, Post };

/** The way out of whatever is touched: a direction, and how deep the body is in it. */
export type Touch = { nx: number; ny: number; nz: number; depth: number };
export const newTouch = (): Touch => ({ nx: 0, ny: 0, nz: 0, depth: 0 });

/**
 * The edges of a ring that are walls. Where a passage cuts a house in two, its outline stays one
 * line and runs back and forth across the open way: such a pair of edges is no wall.
 */
export function wallsOf(ring: Ring): number[] {
	const out: number[] = [];
	for (let k = 0; k < ring.length; k++) {
		const [a, b] = [ring[k]!, ring[(k + 1) % ring.length]!];
		if ((a[0] === b[0] && a[1] === b[1]) || runs(ring, b, a)) continue;
		out.push(a[0], a[1], b[0], b[1]);
	}
	return out;
}

/** Whether a ring has an edge from one corner to another. */
function runs(ring: Ring, [ax, az]: Ring[number], [bx, bz]: Ring[number]): boolean {
	for (let k = 0; k < ring.length; k++) {
		const from = ring[k]!;
		if (from[0] !== ax || from[1] !== az) continue;
		const to = ring[(k + 1) % ring.length]!;
		if (to[0] === bx && to[1] === bz) return true;
	}
	return false;
}

/** What the last look at one block told: the nearest point of its wall. */
const wall = { d: 0, nx: 0, nz: 0 };

/** Of all blocks: the corners of their walls in the order in which one goes along them, the first
 * corner of each block, and its bounds. Where a wall ends and the next one begins elsewhere there is
 * a corner that is no number. */
type Laid = { corners: number[]; from: Int32Array; boxes: Float32Array };
/** Blocks after which the picture may go on: the whole city has 35,000. */
const LOT = 7000;

export function* laying(blocks: readonly Block[]): Generator<void, Laid> {
	const n = blocks.length;
	const laid = { corners: [], from: new Int32Array(n + 1), boxes: new Float32Array(n * 4) };
	for (let i = 0; i < n; i++) {
		if (i % LOT === LOT - 1) yield;
		lay(laid, i, blocks[i]!);
	}
	return laid;
}

function lay({ corners, from, boxes }: Laid, i: number, { rings, walls }: Block): void {
	let [minX, minZ, maxX, maxZ] = [Infinity, Infinity, -Infinity, -Infinity];
	for (const ring of rings) {
		for (const [x, z] of ring) {
			[minX, minZ] = [Math.min(minX, x), Math.min(minZ, z)];
			[maxX, maxZ] = [Math.max(maxX, x), Math.max(maxZ, z)];
		}
	}
	const edges = walls ?? rings.flatMap(wallsOf);
	for (let k = 0; k < edges.length; k += 4) {
		const [ax, az, bx, bz] = [edges[k]!, edges[k + 1]!, edges[k + 2]!, edges[k + 3]!];
		if (!k) corners.push(ax, az);
		else if (corners.at(-2) !== ax || corners.at(-1) !== az)
			corners.push(Number.NaN, Number.NaN, ax, az);
		corners.push(bx, bz);
	}
	boxes.set([minX, minZ, maxX, maxZ], i * 4);
	from[i + 1] = corners.length / 2;
}

export class Solids {
	private readonly grid: Grid;
	private readonly blocks: number;
	/** Of each block: the first of its corners, and the first that is no longer its own. */
	private readonly from: Int32Array;
	private readonly corners: Float32Array;
	private readonly low: Float32Array;
	private readonly high: Float32Array;
	private readonly posts: Float32Array;
	/** Metres within a block's walls from which on it stops whoever stands there. */
	readonly loose: Float32Array;
	/** 1 for what is not there now: a cafe's tables in winter. Blocks first, then posts. */
	readonly gone: Uint8Array;

	/** `laid` are the walls of the same blocks, if they were made beforehand in pieces. */
	constructor(
		blocks: readonly Block[],
		posts: readonly Post[] = [],
		{ corners, from, boxes: bounds }: Laid = made(laying(blocks))
	) {
		const n = blocks.length;
		const boxes = new Float32Array((n + posts.length) * 4);
		this.gone = new Uint8Array(n + posts.length);
		boxes.set(bounds);
		this.blocks = n;
		this.loose = new Float32Array(n);
		this.from = from;
		this.low = Float32Array.from(blocks, (b) => b.low);
		this.high = Float32Array.from(blocks, (b) => b.high);
		this.corners = new Float32Array(corners);
		this.posts = new Float32Array(posts.length * 5);
		posts.forEach(({ x, y, z, r, tall }, i) => {
			this.posts.set([x, z, r, y, y + tall], i * 5);
			boxes.set([x - r, z - r, x + r, z + r], (n + i) * 4);
		});
		this.grid = new Grid(boxes);
	}

	/** Bytes in which all walls lie. */
	get walls(): number {
		return this.corners.byteLength;
	}

	/** The signed distance to a block's wall, negative inside, and the way out. False if far off. */
	private wallOf(i: number, x: number, z: number, r: number): boolean {
		const { corners } = this;
		let inside = false;
		let best = Infinity;
		let [bx, bz] = [0, 0];
		for (let k = this.from[i]! * 2; k < this.from[i + 1]! * 2 - 2; k += 2) {
			const [ax, az] = [corners[k]!, corners[k + 1]!];
			const [ex, ez] = [corners[k + 2]! - ax, corners[k + 3]! - az];
			if (Number.isNaN(ex)) continue;
			if (az > z !== az + ez > z && x < (ex * (z - az)) / ez + ax) inside = !inside;
			const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0), 1);
			const [dx, dz] = [x - ax - ex * t, z - az - ez * t];
			const d = dx * dx + dz * dz;
			if (d >= best) continue;
			best = d;
			if (d > 1e-10) [bx, bz] = [dx, dz];
			// Exactly on the wall: out is square to it, to the right of a ring's own way round.
			else [bx, bz] = [ez, -ex];
		}
		if (!inside && best > r * r) return false;
		const d = Math.sqrt(best);
		const k = (inside ? -1 : 1) / (Math.sqrt(bx * bx + bz * bz) || 1);
		wall.d = inside ? -d : d;
		wall.nx = bx * k;
		wall.nz = bz * k;
		return true;
	}

	/** The deepest thing a standing round body between two heights is in; false when it is free. */
	stands(x: number, z: number, r: number, low: number, high: number, out: Touch): boolean {
		out.depth = 0;
		const { grid, posts, blocks, gone } = this;
		const n = grid.near(x, z, r);
		for (let k = 0; k < n; k++) {
			const i = grid.found[k]!;
			if (gone[i]) continue;
			if (i >= blocks) {
				const p = (i - blocks) * 5;
				if (posts[p + 3]! >= high || posts[p + 4]! <= low) continue;
				const [dx, dz] = [x - posts[p]!, z - posts[p + 1]!];
				const d = Math.sqrt(dx * dx + dz * dz) || 1e-6;
				take(out, r + posts[p + 2]! - d, dx / d, 0, dz / d);
				continue;
			}
			if (this.low[i]! >= high || this.high[i]! <= low) continue;
			if (this.wallOf(i, x, z, r)) take(out, r - wall.d - this.loose[i]!, wall.nx, 0, wall.nz);
		}
		return out.depth > 0;
	}

	/** The deepest thing a ball is in, roofs and the undersides of arches included. */
	holds(x: number, y: number, z: number, r: number, out: Touch): boolean {
		out.depth = 0;
		const { grid, posts, blocks, gone } = this;
		const n = grid.near(x, z, r);
		for (let k = 0; k < n; k++) {
			const i = grid.found[k]!;
			if (gone[i]) continue;
			if (i >= blocks) {
				const p = (i - blocks) * 5;
				const [dx, dz] = [x - posts[p]!, z - posts[p + 1]!];
				const d = Math.sqrt(dx * dx + dz * dz) || 1e-6;
				const v = Math.max(posts[p + 3]! - y, y - posts[p + 4]!);
				cap(out, r, d - posts[p + 2]!, dx / d, dz / d, v, y > posts[p + 4]! ? 1 : -1);
				continue;
			}
			const [low, high] = [this.low[i]!, this.high[i]!];
			if (y - r >= high || y + r <= low || !this.wallOf(i, x, z, r)) continue;
			const up = high - y < y - low;
			cap(out, r, wall.d, wall.nx, wall.nz, up ? y - high : low - y, up ? 1 : -1);
		}
		return out.depth > 0;
	}

	/** The highest roof under a place that is not above `most`, or null in the open. */
	roof(x: number, z: number, most = Infinity): number | null {
		let top: number | null = null;
		const n = this.grid.near(x, z, 0);
		for (let k = 0; k < n; k++) {
			const i = this.grid.found[k]!;
			if (i >= this.blocks || this.gone[i] || this.high[i]! > most) continue;
			if (top !== null && this.high[i]! <= top) continue;
			if (this.wallOf(i, x, z, 0)) top = this.high[i]!;
		}
		return top;
	}
}

function take(out: Touch, depth: number, nx: number, ny: number, nz: number): void {
	if (depth <= out.depth) return;
	out.depth = depth;
	out.nx = nx;
	out.ny = ny;
	out.nz = nz;
}

/**
 * A ball against an upright thing with a flat top and bottom. `h` is the distance to its side and
 * `v` to its nearest end, both negative within; `end` says which end that is.
 */
function cap(
	out: Touch,
	r: number,
	h: number,
	nx: number,
	nz: number,
	v: number,
	end: number
): void {
	if (h > 0 && v > 0) {
		const d = Math.sqrt(h * h + v * v);
		take(out, r - d, (nx * h) / d, (end * v) / d, (nz * h) / d);
	} else if (h > v) take(out, r - h, nx, 0, nz);
	else take(out, r - v, 0, end, 0);
}

/** Blocks before posts, as the solids count them. */
export const sorted = (bodies: readonly Body[]) =>
	[bodies.filter((b): b is Body & Block => !isPost(b)), bodies.filter(isPost)] as const;

/** Bodies of any shape as one lot, blocks before posts as `gone` counts them. */
export const solidsOf = (all: readonly Body[]): Solids => new Solids(...sorted(all));

/** The same in pieces, for whoever builds a place of thousands of bodies beside a running picture. */
export function* solidsInPieces(all: readonly Body[]): Generator<void, Solids> {
	const [blocks, posts] = sorted(all);
	yield;
	const laid = yield* laying(blocks);
	yield;
	return new Solids(blocks, posts, laid);
}
