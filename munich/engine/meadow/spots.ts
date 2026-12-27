// Small tools for whoever answers what grows where: borders of areas, and things that stand in
// the grass.
import type { Pt } from '../../city/geo';

export const smooth = (a: number, b: number, v: number): number => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** A closed line with the box around it, so that most questions end at the box. */
export type Ring = { line: readonly Pt[]; box: [number, number, number, number] };
export const ringOf = (line: readonly Pt[]): Ring => {
	const [xs, zs] = [line.map((p) => p[0]), line.map((p) => p[1])];
	return { line, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
};

function inside({ line }: Ring, x: number, z: number): boolean {
	let odd = false;
	for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
		const [a, b] = [line[i]!, line[j]!];
		if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0])
			odd = !odd;
	}
	return odd;
}

/** Metres to the line, positive outside; from `far` metres on only `far`. */
export function off(ring: Ring, x: number, z: number, far: number): number {
	const [x0, z0, x1, z1] = ring.box;
	if (x < x0 - far || x > x1 + far || z < z0 - far || z > z1 + far) return far;
	const { line } = ring;
	let best = far * far;
	for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
		const [a, b] = [line[j]!, line[i]!];
		const ux = b[0] - a[0];
		const uz = b[1] - a[1];
		const px = x - a[0];
		const pz = z - a[1];
		const t = Math.min(Math.max((px * ux + pz * uz) / (ux * ux + uz * uz || 1), 0), 1);
		const dx = px - ux * t;
		const dz = pz - uz * t;
		best = Math.min(best, dx * dx + dz * dz);
	}
	best = Math.sqrt(best);
	return inside(ring, x, z) ? -best : best;
}

/** Points in squares, so that asking for the nearest one costs the same everywhere. */
export class Spots {
	private readonly cells = new Map<number, number[]>();

	constructor(
		points: Iterable<readonly [number, number, number]>,
		private readonly reach: number
	) {
		for (const p of points) {
			const key = this.key(Math.floor(p[0] / reach), Math.floor(p[1] / reach));
			const list = this.cells.get(key);
			if (list) list.push(...p);
			else this.cells.set(key, [...p]);
		}
	}

	private key(i: number, j: number): number {
		return i * 65536 + j;
	}

	/** The most of `strong(metres, the point's own number)` over all points in reach. */
	most(x: number, z: number, strong: (off: number, own: number) => number): number {
		const i = Math.floor(x / this.reach);
		const j = Math.floor(z / this.reach);
		let best = 0;
		for (let a = i - 1; a <= i + 1; a++)
			for (let b = j - 1; b <= j + 1; b++) {
				const list = this.cells.get(this.key(a, b));
				if (!list) continue;
				for (let k = 0; k < list.length; k += 3) {
					const dx = x - list[k]!;
					const dz = z - list[k + 1]!;
					best = Math.max(best, strong(Math.sqrt(dx * dx + dz * dz), list[k + 2]!));
				}
			}
		return best;
	}
}

/** Bare roots at the foot of a tree whose trunk measures `own` metres. */
export const byTrunk = (d: number, own: number) => 0.8 * smooth(own * 3 + 0.5, own, d);
