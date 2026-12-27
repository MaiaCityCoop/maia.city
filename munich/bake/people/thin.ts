// Thins a net to fewer triangles by folding one point into a neighbour at a time, always where the
// surface changes least, looked at on several bodies at once. Points never move, so every shape
// file goes on fitting; what is kept for the coarse net is part of the finer one.
export type Net = {
	/** Points of the same net on several bodies. */
	shapes: readonly Float64Array[];
	triangles: readonly number[][];
	/** Loops and seams: a point with a number above 0 folds only into one with the same number. */
	loop: (i: number) => number;
	/** How much a place matters: 1 as any other. */
	matters: (i: number) => number;
};

type Quadric = Float64Array;
const add = (a: Quadric, b: Quadric) => {
	for (let k = 0; k < 10; k++) a[k]! += b[k]!;
};
const plane = (a: number, b: number, c: number, d: number, w: number): Quadric =>
	Float64Array.of(
		a * a * w,
		a * b * w,
		a * c * w,
		a * d * w,
		b * b * w,
		b * c * w,
		b * d * w,
		c * c * w,
		c * d * w,
		d * d * w
	);
const away = (q: Quadric, x: number, y: number, z: number) =>
	q[0]! * x * x +
	2 * q[1]! * x * y +
	2 * q[2]! * x * z +
	2 * q[3]! * x +
	q[4]! * y * y +
	2 * q[5]! * y * z +
	2 * q[6]! * y +
	q[7]! * z * z +
	2 * q[8]! * z +
	q[9]!;

const cross = (p: Float64Array, [a, b, c]: readonly number[]) => {
	const e = [0, 1, 2].map((k) => p[b! * 3 + k]! - p[a! * 3 + k]!);
	const f = [0, 1, 2].map((k) => p[c! * 3 + k]! - p[a! * 3 + k]!);
	return [
		e[1]! * f[2]! - e[2]! * f[1]!,
		e[2]! * f[0]! - e[0]! * f[2]!,
		e[0]! * f[1]! - e[1]! * f[0]!
	];
};

class Thinner {
	readonly tris: (number[] | null)[];
	readonly of = new Map<number, Set<number>>();
	private quadrics: Map<number, Quadric>[] = [];
	count: number;

	constructor(private net: Net) {
		this.tris = net.triangles.map((t) => [...t]);
		this.count = this.tris.length;
		for (const [t, tri] of this.tris.entries())
			for (const i of tri!) {
				if (!this.of.has(i)) this.of.set(i, new Set());
				this.of.get(i)!.add(t);
			}
		for (const p of net.shapes) this.quadrics.push(this.measured(p));
	}

	private measured(p: Float64Array): Map<number, Quadric> {
		const own = new Map<number, Quadric>([...this.of.keys()].map((i) => [i, new Float64Array(10)]));
		const edges = new Map<string, [number, number, number[]]>();
		for (const tri of this.tris as number[][]) {
			const n = cross(p, tri);
			const size = Math.hypot(...n) || 1e-12;
			const [a, b, c] = n.map((v) => v / size) as [number, number, number];
			const o = tri[0]! * 3;
			const q = plane(a, b, c, -(a * p[o]! + b * p[o + 1]! + c * p[o + 2]!), size);
			for (const [k, i] of tri.entries()) {
				add(own.get(i)!, q);
				const j = tri[(k + 1) % 3]!;
				const key = i < j ? `${i},${j}` : `${j},${i}`;
				if (edges.has(key)) edges.delete(key);
				else edges.set(key, [i, j, [a, b, c]]);
			}
		}
		// Open edges are held by a plane that stands on them.
		for (const [i, j, n] of edges.values()) {
			const e = [0, 1, 2].map((k) => p[j * 3 + k]! - p[i * 3 + k]!);
			const m = [
				e[1]! * n[2]! - e[2]! * n[1]!,
				e[2]! * n[0]! - e[0]! * n[2]!,
				e[0]! * n[1]! - e[1]! * n[0]!
			];
			const size = Math.hypot(...m) || 1e-12;
			const [a, b, c] = m.map((v) => v / size) as [number, number, number];
			const d = -(a * p[i * 3]! + b * p[i * 3 + 1]! + c * p[i * 3 + 2]!);
			const q = plane(a, b, c, d, size * size * 3);
			add(own.get(i)!, q);
			add(own.get(j)!, q);
		}
		return own;
	}

	private near(i: number): Set<number> {
		const out = new Set<number>();
		for (const t of this.of.get(i)!) for (const j of this.tris[t]!) if (j !== i) out.add(j);
		return out;
	}

	/** What it costs to fold i into j; Infinity where that may not be. */
	private cost(i: number, j: number): number {
		const { net } = this;
		const loop = net.loop(i);
		if (loop && net.loop(j) !== loop) return Infinity;
		let sum = 0;
		for (const [s, p] of net.shapes.entries()) {
			const [x, y, z] = [p[j * 3]!, p[j * 3 + 1]!, p[j * 3 + 2]!];
			sum += away(this.quadrics[s]!.get(i)!, x, y, z);
			const far = Math.hypot(p[i * 3]! - x, p[i * 3 + 1]! - y, p[i * 3 + 2]! - z);
			// Long thin triangles shade badly, so even in the plane a fold is not for nothing.
			sum += far ** 4 * 0.004;
		}
		return Math.max(sum, 0) * net.matters(i);
	}

	private flips(i: number, j: number): boolean {
		const p = this.net.shapes[0]!;
		for (const t of this.of.get(i)!) {
			const tri = this.tris[t]!;
			if (tri.includes(j)) continue;
			const [a, b] = [
				cross(p, tri),
				cross(
					p,
					tri.map((k) => (k === i ? j : k))
				)
			];
			const [x, y] = [Math.hypot(...a), Math.hypot(...b)];
			if (y < 1e-10 || a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]! < 0.25 * x * y) return true;
		}
		// A pinch: both share more neighbours than the two sides of their edge.
		const mine = this.near(i);
		let shared = 0;
		for (const k of this.near(j)) if (mine.has(k)) shared++;
		return shared > 2;
	}

	private best(i: number): [number, number] {
		let [cost, to] = [Infinity, -1];
		for (const j of this.near(i)) {
			const c = this.cost(i, j);
			if (c < cost && !this.flips(i, j)) [cost, to] = [c, j];
		}
		return [cost, to];
	}

	fold(i: number, j: number): Set<number> {
		const touched = this.near(i);
		for (const t of [...this.of.get(i)!]) {
			const tri = this.tris[t]!;
			if (tri.includes(j)) {
				for (const k of tri) this.of.get(k)?.delete(t);
				this.tris[t] = null;
				this.count--;
			} else {
				tri[tri.indexOf(i)] = j;
				this.of.get(j)!.add(t);
			}
		}
		for (const q of this.quadrics) add(q.get(j)!, q.get(i)!);
		this.of.delete(i);
		return touched;
	}

	/** Folds until so many triangles are left. */
	private costs = new Map<number, [number, number]>();
	until(count: number): number[][] {
		if (!this.costs.size) for (const i of this.of.keys()) this.costs.set(i, this.best(i));
		while (this.count > count) {
			let [cost, at] = [Infinity, -1];
			for (const [i, [c]] of this.costs) if (c < cost) [cost, at] = [c, i];
			if (at < 0) break;
			const [, to] = this.costs.get(at)!;
			this.costs.delete(at);
			const touched = this.fold(at, to);
			for (const k of touched) if (this.of.has(k)) this.costs.set(k, this.best(k));
		}
		return this.tris.filter((t): t is number[] => !!t).map((t) => [...t]);
	}
}

/** The same net with fewer and fewer triangles, one for every number asked for, largest first. */
export function thinned(net: Net, counts: readonly number[]): number[][][] {
	const own = new Thinner(net);
	return counts.map((n) => own.until(n));
}
