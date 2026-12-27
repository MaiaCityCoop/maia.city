// A tree of boxes over triangles, so that a ray meets a million of them in a few dozen steps. Built
// once per bake; every look-up works in arrays of its own and allocates nothing.

const LEAF = 4;
const BINS = 12;

export class Tree {
	/** Six numbers per node: the low and the high corner of its box. */
	private readonly box: Float32Array;
	/** Per node: the first triangle of a leaf, or its second child (the first one follows it). */
	private readonly link: Uint32Array;
	private readonly count: Uint16Array;
	/** One corner and two edges per triangle, in the tree's own order. */
	private readonly tri: Float32Array;
	/** The triangle's number as it was handed in. */
	private readonly order: Uint32Array;
	private readonly stack = new Uint32Array(96);
	private nodes = 0;
	/** Metres to what the last nearest() found. */
	far = 0;
	rays = 0;

	/** `corners` holds nine numbers per triangle. */
	constructor(corners: Float32Array) {
		const n = corners.length / 9;
		this.order = Uint32Array.from({ length: n }, (_, i) => i);
		const room = Math.max(2 * n, 2);
		this.box = new Float32Array(room * 6);
		this.link = new Uint32Array(room);
		this.count = new Uint16Array(room);
		this.tri = new Float32Array(n * 9);
		if (n) this.split(corners, n);
		for (let k = 0; k < n; k++) {
			const at = this.order[k]! * 9;
			for (let c = 0; c < 3; c++) {
				this.tri[k * 9 + c] = corners[at + c]!;
				this.tri[k * 9 + 3 + c] = corners[at + 3 + c]! - corners[at + c]!;
				this.tri[k * 9 + 6 + c] = corners[at + 6 + c]! - corners[at + c]!;
			}
		}
	}

	private split(corners: Float32Array, n: number): void {
		const middle = new Float32Array(n * 3);
		for (let i = 0; i < n; i++)
			for (let c = 0; c < 3; c++)
				middle[i * 3 + c] =
					(corners[i * 9 + c]! + corners[i * 9 + 3 + c]! + corners[i * 9 + 6 + c]!) / 3;
		// A node's first child follows it at once; the second one's place is noted when it comes.
		const jobs: [from: number, to: number, parent: number][] = [[0, n, -1]];
		while (jobs.length) {
			const [from, to, parent] = jobs.pop()!;
			const node = this.nodes++;
			if (parent >= 0) this.link[parent] = node;
			this.bound(node, corners, from, to);
			const at = to - from <= LEAF ? -1 : this.cut(corners, middle, from, to);
			if (at < 0) {
				this.link[node] = from;
				this.count[node] = to - from;
				continue;
			}
			jobs.push([at, to, node], [from, at, -1]);
		}
	}

	private bound(node: number, corners: Float32Array, from: number, to: number): void {
		const { box, order } = this;
		const b = node * 6;
		box.fill(Infinity, b, b + 3);
		box.fill(-Infinity, b + 3, b + 6);
		for (let k = from; k < to; k++)
			for (let v = 0; v < 9; v++) {
				const value = corners[order[k]! * 9 + v]!;
				const c = v % 3;
				if (value < box[b + c]!) box[b + c] = value;
				if (value > box[b + 3 + c]!) box[b + 3 + c] = value;
			}
	}

	/** Sorts the triangles of a node into two halves where the boxes come out smallest. */
	private cut(corners: Float32Array, middle: Float32Array, from: number, to: number): number {
		const { order } = this;
		const [low, high] = [
			[Infinity, Infinity, Infinity],
			[-Infinity, -Infinity, -Infinity]
		];
		for (let k = from; k < to; k++)
			for (let c = 0; c < 3; c++) {
				const v = middle[order[k]! * 3 + c]!;
				low[c] = Math.min(low[c]!, v);
				high[c] = Math.max(high[c]!, v);
			}
		const wide = low.map((v, c) => high[c]! - v);
		const axis = wide.indexOf(Math.max(...wide));
		// Triangles on one spot cannot be told apart: they stay together, as many as a leaf can count.
		if (wide[axis]! < 1e-5) return to - from < 65_535 ? -1 : (from + to) >> 1;
		const edge = this.cheapest(corners, middle, axis, low[axis]!, wide[axis]!, from, to);
		let [i, j] = [from, to - 1];
		while (i <= j) {
			if (middle[order[i]! * 3 + axis]! < edge) i++;
			else {
				[order[i], order[j]] = [order[j]!, order[i]!];
				j--;
			}
		}
		return i === from || i === to ? (from + to) >> 1 : i;
	}

	private cheapest(
		corners: Float32Array,
		middle: Float32Array,
		axis: number,
		low: number,
		wide: number,
		from: number,
		to: number
	): number {
		const { order } = this;
		const boxes = Array.from({ length: BINS }, () => [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]);
		const many = new Uint32Array(BINS);
		// A sample is enough to find a good cut among very many.
		const step = Math.max(Math.floor((to - from) / 20_000), 1);
		for (let k = from; k < to; k += step) {
			const t = order[k]!;
			const bin = Math.min(Math.floor(((middle[t * 3 + axis]! - low) / wide) * BINS), BINS - 1);
			many[bin]!++;
			const b = boxes[bin]!;
			for (let v = 0; v < 9; v++) {
				const value = corners[t * 9 + v]!;
				const c = v % 3;
				if (value < b[c]!) b[c] = value;
				if (value > b[c + 3]!) b[c + 3] = value;
			}
		}
		const cost = (list: number[]) => {
			const b = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30];
			let n = 0;
			for (const i of list) {
				n += many[i]!;
				for (let c = 0; c < 3; c++) {
					b[c] = Math.min(b[c]!, boxes[i]![c]!);
					b[c + 3] = Math.max(b[c + 3]!, boxes[i]![c + 3]!);
				}
			}
			if (!n) return 0;
			const [x, y, z] = [b[3]! - b[0]!, b[4]! - b[1]!, b[5]! - b[2]!];
			return n * (x * y + y * z + z * x);
		};
		let [best, least] = [BINS / 2, Infinity];
		const all = Array.from({ length: BINS }, (_, i) => i);
		for (let i = 1; i < BINS; i++) {
			const sum = cost(all.slice(0, i)) + cost(all.slice(i));
			if (sum < least) [best, least] = [i, sum];
		}
		return low + (wide * best) / BINS;
	}

	/** The number of the first triangle a ray meets within `most` metres, or -1; see `far`. */
	nearest(
		ox: number,
		oy: number,
		oz: number,
		dx: number,
		dy: number,
		dz: number,
		most: number
	): number {
		return this.walk(ox, oy, oz, dx, dy, dz, most, false);
	}

	/** True when anything stands on the way. */
	blocked(
		ox: number,
		oy: number,
		oz: number,
		dx: number,
		dy: number,
		dz: number,
		most: number
	): boolean {
		return this.walk(ox, oy, oz, dx, dy, dz, most, true) >= 0;
	}

	private walk(
		ox: number,
		oy: number,
		oz: number,
		dx: number,
		dy: number,
		dz: number,
		most: number,
		any: boolean
	): number {
		this.rays++;
		const { box, link, count, tri, stack } = this;
		if (!this.nodes) return -1;
		const ix = 1 / (dx || 1e-12);
		const iy = 1 / (dy || 1e-12);
		const iz = 1 / (dz || 1e-12);
		let best = most;
		let hit = -1;
		let top = 0;
		let node = 0;
		for (;;) {
			const b = node * 6;
			const x0 = (box[b]! - ox) * ix;
			const x1 = (box[b + 3]! - ox) * ix;
			const y0 = (box[b + 1]! - oy) * iy;
			const y1 = (box[b + 4]! - oy) * iy;
			const z0 = (box[b + 2]! - oz) * iz;
			const z1 = (box[b + 5]! - oz) * iz;
			let near = Math.min(x0, x1);
			let far = Math.max(x0, x1);
			const yn = Math.min(y0, y1);
			const yf = Math.max(y0, y1);
			if (yn > near) near = yn;
			if (yf < far) far = yf;
			const zn = Math.min(z0, z1);
			const zf = Math.max(z0, z1);
			if (zn > near) near = zn;
			if (zf < far) far = zf;
			if (far >= near && far > 0 && near < best) {
				const n = count[node]!;
				if (!n) {
					stack[top++] = link[node]!;
					node++;
					continue;
				}
				for (let k = link[node]!, end = k + n; k < end; k++) {
					const t = k * 9;
					const e1x = tri[t + 3]!;
					const e1y = tri[t + 4]!;
					const e1z = tri[t + 5]!;
					const e2x = tri[t + 6]!;
					const e2y = tri[t + 7]!;
					const e2z = tri[t + 8]!;
					const px = dy * e2z - dz * e2y;
					const py = dz * e2x - dx * e2z;
					const pz = dx * e2y - dy * e2x;
					const det = e1x * px + e1y * py + e1z * pz;
					if (det > -1e-10 && det < 1e-10) continue;
					const inv = 1 / det;
					const sx = ox - tri[t]!;
					const sy = oy - tri[t + 1]!;
					const sz = oz - tri[t + 2]!;
					const u = (sx * px + sy * py + sz * pz) * inv;
					if (u < 0 || u > 1) continue;
					const qx = sy * e1z - sz * e1y;
					const qy = sz * e1x - sx * e1z;
					const qz = sx * e1y - sy * e1x;
					const v = (dx * qx + dy * qy + dz * qz) * inv;
					if (v < 0 || u + v > 1) continue;
					const w = (e2x * qx + e2y * qy + e2z * qz) * inv;
					if (w <= 1e-4 || w >= best) continue;
					if (any) return this.order[k]!;
					best = w;
					hit = k;
				}
			}
			if (!top) break;
			node = stack[--top]!;
		}
		this.far = best;
		return hit < 0 ? -1 : this.order[hit]!;
	}
}
