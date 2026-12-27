// The ground's height: a coarse grid, read bilinearly. Everything that stands on the ground asks
// this one function, so nothing floats or sinks.
import type { Box } from './geo';

export type HeightMeta = { box: Box; cols: number; rows: number; step: number };
export type HeightAt = (x: number, z: number) => number;

/** Street banks at the river which the coarse grid has smoothed away: middle, metres round it and
 * metres high. No house stands within their reach. The right end of the Wittelsbacherbrücke. */
export const BANKED = [{ x: -528, z: 1677, reach: 66, high: 1.9 }] as const;
export function banked(x: number, z: number): number {
	let more = 0;
	for (const it of BANKED) {
		const far = Math.hypot(x - it.x, z - it.z) / it.reach;
		if (far < 1) more += it.high * 0.5 * (1 + Math.cos(far * Math.PI));
	}
	return more;
}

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
			(at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv +
			banked(x, z)
		);
	};
}
