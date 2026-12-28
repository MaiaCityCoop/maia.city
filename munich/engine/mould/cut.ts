// Reads the bodies of something out of the very shape it is drawn with: a statue, a fountain, a
// porch, a pier. The shape is cut into layers over the ground, each layer into squares of a metre,
// and what hangs together in a square becomes one upright body with the outline of its corners. So
// nobody writes a second list, and whoever changes the model changes what stops a walker.
import type { Ring } from '../../city/outlines';
import type { HeightAt } from '../../city/height';
import type { Body } from '../body';
import { made } from '../render/queue';

/** Corners, and which three make a triangle. Without `index` they come three by three. */
export type Shape = { position: ArrayLike<number>; index?: ArrayLike<number> | null };

/** Metres over the ground between which a layer lies: over the knee, over the head, and as high as
 * a drone flies past a column. What is lower than the first is climbed. */
export const LAYERS = [0.42, 1.85, 4, 8, 14, 22] as const;
/** Metres along a square, squares of a finer grid in it along each side, and between two points
 * that are looked at along an edge. */
const [TILE, FINE, PACE] = [1, 4, 0.2];
/** Metres to which places are rounded, so that corners many triangles share count once. */
const GRAIN = 0.02;
/** Points, and squares, after which a picture may be drawn. */
const [POINTS, SQUARES] = [6000, 400];
/** Thinner and shorter than this it is a wire or a twig. */
const LEAST = 0.03;

type Pile = { x: number[]; z: number[]; low: number; high: number; cells: number[] };

/** The ground under a shape, asked once for each square metre. */
function groundOf(land: HeightAt): HeightAt {
	const known = new Map<number, number>();
	return (x, z) => {
		const [i, j] = [Math.floor(x), Math.floor(z)];
		const key = i * 65536 + j;
		let y = known.get(key);
		if (y === undefined) known.set(key, (y = land(i + 0.5, j + 0.5)));
		return y;
	};
}

/** The outline round some points, corners only. */
export function hull(xs: readonly number[], zs: readonly number[]): Ring {
	const order = xs.map((_, i) => i).sort((a, b) => xs[a]! - xs[b]! || zs[a]! - zs[b]!);
	const turn = (o: number, a: number, b: number) =>
		(xs[a]! - xs[o]!) * (zs[b]! - zs[o]!) - (zs[a]! - zs[o]!) * (xs[b]! - xs[o]!);
	const half = (list: number[]) => {
		const out: number[] = [];
		for (const i of list) {
			while (out.length > 1 && turn(out.at(-2)!, out.at(-1)!, i) <= 1e-9) out.pop();
			out.push(i);
		}
		out.pop();
		return out;
	};
	return [...half(order), ...half(order.reverse())].map((i) => [xs[i]!, zs[i]!]);
}

/** One shape on its way into bodies: every triangle leaves its points in the squares it crosses. */
class Cutter {
	private readonly piles = new Map<number, Pile>();
	private readonly seen = new Set<number>();
	private poly: number[] = [];
	/** Points looked at: what the work is measured in. */
	looked = 0;
	constructor(private readonly skip?: (x: number, z: number) => boolean) {}

	/** Cuts a polygon (x, y, z ...) to what lies on one side of a height. */
	private clip(poly: number[], y: number, up: 1 | -1): number[] {
		const out: number[] = [];
		for (let i = 0; i < poly.length; i += 3) {
			const j = (i + 3) % poly.length;
			const [a, b] = [(poly[i + 1]! - y) * up, (poly[j + 1]! - y) * up];
			if (a >= 0) out.push(poly[i]!, poly[i + 1]!, poly[i + 2]!);
			if (a >= 0 === b >= 0) continue;
			const t = a / (a - b);
			for (let k = 0; k < 3; k++) out.push(poly[i + k]! + (poly[j + k]! - poly[i + k]!) * t);
		}
		return out;
	}

	add(poly: number[], layer: number, low: number, high: number): void {
		this.poly = this.clip(this.clip(poly, low, 1), high, -1);
		const p = this.poly;
		for (let i = 0; i < p.length; i += 3) {
			const j = (i + 3) % p.length;
			const [dx, dy, dz] = [p[j]! - p[i]!, p[j + 1]! - p[i + 1]!, p[j + 2]! - p[i + 2]!];
			const n = Math.max(Math.ceil(Math.hypot(dx, dz) / PACE), 1);
			this.looked += n;
			for (let k = 0; k < n; k++)
				this.point(layer, p[i]! + (dx * k) / n, p[i + 1]! + (dy * k) / n, p[i + 2]! + (dz * k) / n);
		}
	}

	private point(layer: number, x: number, y: number, z: number): void {
		const [i, j] = [Math.floor(x / TILE), Math.floor(z / TILE)];
		const key = ((i + 4096) * 8192 + j + 4096) * LAYERS.length + layer;
		const [u, v] = [Math.round(x / GRAIN), Math.round(z / GRAIN)];
		const mark = ((u + 262144) * 524288 + v + 262144) * LAYERS.length + layer;
		if (this.seen.has(mark)) {
			const pile = this.piles.get(key);
			if (pile) [pile.low, pile.high] = [Math.min(pile.low, y), Math.max(pile.high, y)];
			return;
		}
		this.seen.add(mark);
		// The ways in are asked for the lowest layer alone: over them hang arches and boards.
		if (layer === 1 && this.skip?.(x, z)) return;
		let pile = this.piles.get(key);
		if (!pile) this.piles.set(key, (pile = { x: [], z: [], low: y, high: y, cells: [] }));
		[pile.low, pile.high] = [Math.min(pile.low, y), Math.max(pile.high, y)];
		pile.x.push(u * GRAIN);
		pile.z.push(v * GRAIN);
		const c = Math.min(Math.floor((x / TILE - i) * FINE), FINE - 1);
		pile.cells.push(Math.min(Math.floor((z / TILE - j) * FINE), FINE - 1) * FINE + c);
	}

	/** What hangs together in each square, as one body each. */
	*bodies(what: string): Generator<void, Body[]> {
		const out: Body[] = [];
		let n = 0;
		for (const pile of this.piles.values()) {
			if (++n % SQUARES === 0) yield;
			for (const group of joined(pile.cells)) {
				const own = pile.cells.flatMap((c, k) => (group & (1 << c) ? [k] : []));
				const ring = hull(
					own.map((k) => pile.x[k]!),
					own.map((k) => pile.z[k]!)
				);
				if (ring.length < 3) {
					// Seen from above a flat wall is a line: it gets the thickness of a hand.
					if (ring.length < 2) continue;
					const [[ax, az], [bx, bz]] = ring as [[number, number], [number, number]];
					const long = Math.hypot(bx - ax, bz - az);
					if (long < LEAST) continue;
					const [nx, nz] = [((bz - az) / long) * LEAST, ((ax - bx) / long) * LEAST];
					ring.push([bx + nx, bz + nz], [ax + nx, az + nz]);
				}
				out.push({ what, rings: [ring], low: pile.low, high: pile.high });
			}
		}
		return out;
	}
}

/** Groups of the small squares that touch, corners included, each as a mask of bits. */
function joined(cells: readonly number[]): number[] {
	let left = 0;
	for (const c of cells) left |= 1 << c;
	const out: number[] = [];
	while (left) {
		let group = left & -left;
		for (let grown = 0; grown !== group; ) {
			grown = group;
			for (let c = 0; c < FINE * FINE; c++) if (grown & (1 << c)) group |= ROUND[c]! & left;
		}
		out.push(group);
		left &= ~group;
	}
	return out;
}
const ROUND = Array.from({ length: FINE * FINE }, (_, c) => {
	let mask = 0;
	for (let d = 0; d < FINE * FINE; d++)
		if (
			Math.abs((c % FINE) - (d % FINE)) < 2 &&
			Math.abs(Math.floor(c / FINE) - Math.floor(d / FINE)) < 2
		)
			mask |= 1 << d;
	return mask;
});

export type Limits = {
	/** Leaves out places where others answer: rooms behind a door, a way through a gate. */
	skip?(x: number, z: number): boolean;
	/** Leaves out what begins higher than this: a street over the piers. */
	under?(x: number, z: number): number;
};

/** The bodies of a shape that lies in the city's own metres. */
export const cut = (shape: Shape, what: string, land: HeightAt, limits?: Limits): Body[] =>
	made(cutting(shape, what, land, limits));

/** The same in pieces, for whoever does it beside a running picture. */
export function* cutting(
	{ position: p, index }: Shape,
	what: string,
	land: HeightAt,
	{ skip, under }: Limits = {}
): Generator<void, Body[]> {
	const [ground, cutter] = [groundOf(land), new Cutter(skip)];
	const count = index ? index.length : p.length / 3;
	const [from, to] = [LAYERS[0], LAYERS.at(-1)!];
	let rest = POINTS;
	for (let i = 0; i < count; i += 3) {
		// A corner nobody asks about costs as much as a few points.
		if (cutter.looked + i > rest) {
			rest = cutter.looked + i + POINTS;
			yield;
		}
		const [a, b, c] = index
			? [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3]
			: [i * 3, i * 3 + 3, i * 3 + 6];
		const [x, z] = [(p[a]! + p[b]! + p[c]!) / 3, (p[a + 2]! + p[b + 2]! + p[c + 2]!) / 3];
		const y = ground(x, z);
		const least = Math.min(p[a + 1]!, p[b + 1]!, p[c + 1]!) - y;
		const most = Math.max(p[a + 1]!, p[b + 1]!, p[c + 1]!) - y;
		if (least > to || most < from || (under && least + y > under(x, z))) continue;
		const poly = [
			...[p[a]!, p[a + 1]!, p[a + 2]!],
			...[p[b]!, p[b + 1]!, p[b + 2]!],
			...[p[c]!, p[c + 1]!, p[c + 2]!]
		];
		for (let k = 1; k < LAYERS.length; k++)
			if (least < LAYERS[k]! && most > LAYERS[k - 1]!)
				cutter.add(poly, k, y + LAYERS[k - 1]!, y + LAYERS[k]!);
	}
	return yield* cutter.bodies(what);
}
