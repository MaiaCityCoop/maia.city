// How much of the sky every point of the skin sees, from rays against the skin around it: the dark
// of nostrils, ears and the line between the lips. What sees nothing at all, as the inside of the
// mouth, is no part of the picture and is left out by whoever asks.
type P = Float64Array;

/** The triangles of a net, sorted into small cubes. */
class Grid {
	private cells = new Map<number, number[]>();
	constructor(
		private p: P,
		private tris: readonly number[][],
		private size: number
	) {
		for (const [t, tri] of tris.entries()) {
			const low = [0, 1, 2].map((k) => Math.min(...tri.map((i) => p[i * 3 + k]!)));
			const high = [0, 1, 2].map((k) => Math.max(...tri.map((i) => p[i * 3 + k]!)));
			const [a, b] = [low, high].map((c) => c.map((v) => Math.floor(v / size)));
			for (let x = a![0]!; x <= b![0]!; x++)
				for (let y = a![1]!; y <= b![1]!; y++)
					for (let z = a![2]!; z <= b![2]!; z++) {
						const key = this.key(x, y, z);
						if (!this.cells.has(key)) this.cells.set(key, []);
						this.cells.get(key)!.push(t);
					}
		}
	}
	private key = (x: number, y: number, z: number) =>
		(x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);

	/** Whether a ray meets a triangle before `far`. */
	hits(o: readonly number[], d: readonly number[], far: number): boolean {
		let last = -1;
		for (let t = 0; t <= far; t += this.size * 0.5) {
			const [x, y, z] = o.map((v, k) => Math.floor((v + d[k]! * t) / this.size));
			const key = this.key(x!, y!, z!);
			if (key === last) continue;
			last = key;
			for (const tri of this.cells.get(key) ?? [])
				if (this.meets(this.tris[tri]!, o, d, far)) return true;
		}
		return false;
	}

	private meets(tri: number[], o: readonly number[], d: readonly number[], far: number): boolean {
		const { p } = this;
		const [a, b, c] = [tri[0]! * 3, tri[1]! * 3, tri[2]! * 3];
		const [e1x, e1y, e1z] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
		const [e2x, e2y, e2z] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
		const [dx, dy, dz] = [d[0]!, d[1]!, d[2]!];
		const [hx, hy, hz] = [dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x];
		const det = e1x * hx + e1y * hy + e1z * hz;
		if (Math.abs(det) < 1e-14) return false;
		const [sx, sy, sz] = [o[0]! - p[a]!, o[1]! - p[a + 1]!, o[2]! - p[a + 2]!];
		const u = (sx * hx + sy * hy + sz * hz) / det;
		if (u < 0 || u > 1) return false;
		const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x];
		const w = (dx * qx + dy * qy + dz * qz) / det;
		if (w < 0 || u + w > 1) return false;
		const t = (e2x * qx + e2y * qy + e2z * qz) / det;
		return t > 0.0004 && t < far;
	}
}

export const triangles = (quads: readonly number[][]): number[][] =>
	quads.flatMap(([a, b, c, d]) =>
		d === undefined
			? [[a!, b!, c!]]
			: [
					[a!, b!, c!],
					[a!, c!, d]
				]
	);

/** The way out of the skin at every point. */
export function normals(p: P | Float32Array, tris: readonly number[][]): Float64Array {
	const n = new Float64Array(p.length);
	for (const [a, b, c] of tris as [number, number, number][]) {
		const e = [0, 1, 2].map((k) => p[b * 3 + k]! - p[a * 3 + k]!);
		const f = [0, 1, 2].map((k) => p[c * 3 + k]! - p[a * 3 + k]!);
		for (let k = 0; k < 3; k++) {
			const own = e[(k + 1) % 3]! * f[(k + 2) % 3]! - e[(k + 2) % 3]! * f[(k + 1) % 3]!;
			for (const i of [a, b, c]) n[i * 3 + k]! += own;
		}
	}
	for (let i = 0; i < n.length; i += 3) {
		const size = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1;
		for (let k = 0; k < 3; k++) n[i + k]! /= size;
	}
	return n;
}

const RAYS = 48;
const FAR = 0.11;

/** For every point asked for the share of its sky that is free. */
export function openness(
	p: P,
	tris: readonly number[][],
	ask: readonly number[]
): Map<number, number> {
	const grid = new Grid(p, tris, 0.009);
	const n = normals(p, tris);
	const out = new Map<number, number>();
	for (const i of ask) {
		const way = [n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!] as const;
		const side = Math.abs(way[1]) < 0.9 ? [way[2], 0, -way[0]] : [0, -way[2], way[1]];
		const long = Math.hypot(...side) || 1;
		const a = side.map((v) => v / long) as [number, number, number];
		const b = [
			way[1] * a[2] - way[2] * a[1],
			way[2] * a[0] - way[0] * a[2],
			way[0] * a[1] - way[1] * a[0]
		];
		const from = way.map((v, k) => p[i * 3 + k]! + v * 0.0006);
		let free = 0;
		for (let r = 0; r < RAYS; r++) {
			const [u, t] = [(r + 0.5) / RAYS, r * 2.399963];
			const flat = Math.sqrt(u);
			const [x, y, z] = [flat * Math.cos(t), flat * Math.sin(t), Math.sqrt(1 - u)];
			if (
				!grid.hits(
					from,
					way.map((v, k) => v * z + a[k]! * x + b[k]! * y),
					FAR
				)
			)
				free++;
		}
		out.set(i, free / RAYS);
	}
	return out;
}
