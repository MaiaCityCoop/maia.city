// A quick way to ask which path samples lie around a place.
import type { Pt } from '../../../city/geo';

const CELL = 6;
export type Sample = { path: number; s: number; x: number; z: number; dx: number; dz: number };

export class Near {
	private cells = new Map<number, Sample[]>();
	private key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;

	add(s: Sample): void {
		const k = this.key(Math.floor(s.x / CELL), Math.floor(s.z / CELL));
		const cell = this.cells.get(k);
		if (cell) cell.push(s);
		else this.cells.set(k, [s]);
	}

	/** Every sample closer than `r`, which may be at most the size of a cell. */
	*around(x: number, z: number, r: number): Generator<Sample> {
		const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
		for (let a = i - 1; a <= i + 1; a++)
			for (let b = j - 1; b <= j + 1; b++)
				for (const s of this.cells.get(this.key(a, b)) ?? [])
					if ((s.x - x) ** 2 + (s.z - z) ** 2 < r * r) yield s;
	}
}

/** Samples along a line of points that already lie close together. */
export function* along(line: readonly Pt[], path: number): Generator<Sample> {
	let s = 0;
	for (let i = 0; i < line.length; i++) {
		const [x, z] = line[i]!;
		const a = line[Math.max(i - 1, 0)]!;
		const b = line[Math.min(i + 1, line.length - 1)]!;
		const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		if (i) s += Math.hypot(x - a[0], z - a[1]);
		yield { path, s, x, z, dx: (b[0] - a[0]) / d, dz: (b[1] - a[1]) / d };
	}
}
