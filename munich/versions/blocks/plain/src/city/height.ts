// The ground's height: a coarse grid, read bilinearly. Everything that stands on the ground asks
// this one function, so nothing floats or sinks.
import type { Box } from './geo';

export type HeightMeta = { box: Box; cols: number; rows: number; step: number };
export type HeightAt = (x: number, z: number) => number;

export function heightField(meta: HeightMeta, cm: Int16Array): HeightAt {
	const { box, cols, rows, step } = meta;
	return (x, z) => {
		const u = Math.min(Math.max((x - box.minX) / step, 0), cols - 1.001);
		const v = Math.min(Math.max((z - box.minZ) / step, 0), rows - 1.001);
		const i = Math.floor(u);
		const j = Math.floor(v);
		const fu = u - i;
		const fv = v - j;
		const at = (c: number, r: number) => cm[r * cols + c]! / 100;
		return (
			(at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) +
			(at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
		);
	};
}
