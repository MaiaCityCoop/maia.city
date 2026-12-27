// Outside the centre the ground is cut into pieces up to 128 metres long, which is right for the
// level town and wrong on the high bank of the Isar: a triangle from its foot to its top is a
// plank, metres over the land or under it. Here such triangles are divided until they lie on it.
// An edge is divided for what is under that edge alone, so both its triangles agree about it.
import type { Box } from '../../city/geo';
import type { HeightAt } from '../../city/height';

/** Metres a plank may leave the land by, and the length below which it is never divided. */
const [OFF, LEAST] = [0.16, 5];
/** Edges made here are allowed a little more, or a flat side would be cut into ever finer slivers;
 * and square metres below which a triangle stays whole whatever lies under it. */
const [MADE, SMALL] = [1.6, 2];
/** Places on which another part lays something as thin as a hand, and how far the ground may leave the
 * land there: the gravel of the beer garden at the Chinese Tower lies seven centimetres high. */
const THIN: Box = { minX: 1208, minZ: -1782, maxX: 1332, maxZ: -1626 };
const UNDER = 0.03;
export type Corner = { x: number; z: number; lift: number };

/** What an edge may leave the land by; asked of the edge alone, or its two triangles would part. */
const most = (a: Corner, b: Corner): number =>
	Math.max(a.x, b.x) > THIN.minX &&
	Math.min(a.x, b.x) < THIN.maxX &&
	Math.max(a.z, b.z) > THIN.minZ &&
	Math.min(a.z, b.z) < THIN.maxZ
		? UNDER
		: OFF;

/** Whether the land under a straight edge is more than `off` metres away from it. */
function leaves(a: Corner, b: Corner, height: HeightAt, off: number): boolean {
	const [dx, dz] = [b.x - a.x, b.z - a.z];
	if (dx * dx + dz * dz < LEAST * LEAST) return false;
	const [from, to] = [height(a.x, a.z), height(b.x, b.z)];
	for (const t of [0.5, 0.25, 0.75])
		if (Math.abs(height(a.x + dx * t, a.z + dz * t) - from - (to - from) * t) > off) return true;
	return false;
}

/** Whether the land in a square bends at all; most of the town is spared the closer look. */
export function bends(x0: number, z0: number, size: number, height: HeightAt): boolean {
	const n = Math.max(size / 16, 2);
	const step = size / n;
	const at = (i: number, j: number) => height(x0 + i * step, z0 + j * step);
	const off = (a: number, b: number, c: number) => Math.abs(a + c - 2 * b) > OFF / 4;
	for (let i = 0; i <= n; i++)
		for (let j = 1; j < n; j++) {
			if (off(at(i, j - 1), at(i, j), at(i, j + 1))) return true;
			if (off(at(j - 1, i), at(j, i), at(j + 1, i))) return true;
		}
	return false;
}

/** The edges of one piece: which are divided, and where. */
class Edges {
	private readonly middles = new Map<number, number>();
	private readonly known = new Map<number, boolean>();
	private readonly made = new Set<number>();
	constructor(
		private readonly corners: Corner[],
		private readonly height: HeightAt
	) {}

	private key = (a: number, b: number) => Math.min(a, b) * 2 ** 26 + Math.max(a, b);

	divided(a: number, b: number): boolean {
		const k = this.key(a, b);
		let is = this.known.get(k);
		if (is === undefined) {
			const [p, q] = [this.corners[a]!, this.corners[b]!];
			is = leaves(p, q, this.height, most(p, q) * (this.made.has(k) ? MADE : 1));
			this.known.set(k, is);
		}
		return is;
	}
	middle(a: number, b: number): number {
		const k = this.key(a, b);
		let i = this.middles.get(k);
		if (i === undefined) {
			const [p, q] = [this.corners[a]!, this.corners[b]!];
			i = this.corners.length;
			this.corners.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, lift: (p.lift + q.lift) / 2 });
			this.middles.set(k, i);
			if (this.made.has(k)) this.make(a, i).make(i, b);
		}
		return i;
	}
	/** Tells that an edge lies inside a triangle of the map. */
	make(a: number, b: number): this {
		this.made.add(this.key(a, b));
		return this;
	}
	small(a: number, b: number, c: number): boolean {
		const [p, q, r] = [this.corners[a]!, this.corners[b]!, this.corners[c]!];
		return Math.abs((q.x - p.x) * (r.z - p.z) - (r.x - p.x) * (q.z - p.z)) < 2 * SMALL;
	}
}

/** Lays triangles on the land: takes three corners each, gives as many as it needs. */
export function bent(corners: Corner[], index: readonly number[], height: HeightAt): number[] {
	const out: number[] = [];
	const edges = new Edges(corners, height);
	const open: number[] = [...index];
	while (open.length) {
		const [c, b, a] = [open.pop()!, open.pop()!, open.pop()!];
		const cut = [edges.divided(a, b), edges.divided(b, c), edges.divided(c, a)];
		const count = edges.small(a, b, c) ? 0 : cut.filter(Boolean).length;
		if (!count) {
			out.push(a, b, c);
			continue;
		}
		if (count === 3) {
			const [p, q, r] = [edges.middle(a, b), edges.middle(b, c), edges.middle(c, a)];
			edges.make(p, q).make(q, r).make(r, p);
			open.push(a, p, r, p, b, q, r, q, c, p, q, r);
			continue;
		}
		// Turned so that the first edge is divided, and with two of them the second as well.
		const first = count === 1 ? cut.indexOf(true) : (cut.indexOf(false) + 1) % 3;
		const [u, v, w] = [0, 1, 2].map((k) => [a, b, c][(first + k) % 3]!) as [number, number, number];
		const p = edges.middle(u, v);
		if (count === 1) {
			edges.make(p, w);
			open.push(u, p, w, p, v, w);
			continue;
		}
		const q = edges.middle(v, w);
		edges.make(p, q).make(u, q);
		open.push(p, v, q, u, p, q, u, q, w);
	}
	return out;
}
