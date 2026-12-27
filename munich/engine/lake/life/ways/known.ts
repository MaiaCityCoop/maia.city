// The shore's own questions cost a walk along the whole bank each. Flocks ask them hundreds of
// thousands of times in the same few places, so every answer is kept on a fine grid and read
// between its corners.
import type { Ground } from './flock';

type Ask = (x: number, z: number) => number;
export type Box = { minX: number; minZ: number; maxX: number; maxZ: number };

/** Metres between two kept answers. The bank is drawn from points several metres apart. */
const STEP = 0.5;

export function remember(ask: Ask, { minX, minZ, maxX, maxZ }: Box, step = STEP): Ask {
	const wide = Math.ceil((maxX - minX) / step) + 2;
	const deep = Math.ceil((maxZ - minZ) / step) + 2;
	const kept = new Float32Array(wide * deep).fill(Number.NaN);
	const corner = (i: number, j: number): number => {
		const at = j * wide + i;
		const v = kept[at]!;
		if (!Number.isNaN(v)) return v;
		kept[at] = ask(minX + i * step, minZ + j * step);
		// Read back, so that the first who asks hears the same as everybody after him.
		return kept[at]!;
	};
	return (x, z) => {
		const u = (x - minX) / step;
		const v = (z - minZ) / step;
		const i = Math.floor(u);
		const j = Math.floor(v);
		if (i < 0 || j < 0 || i > wide - 2 || j > deep - 2) return ask(x, z);
		const a = corner(i, j) + (corner(i + 1, j) - corner(i, j)) * (u - i);
		const b = corner(i, j + 1) + (corner(i + 1, j + 1) - corner(i, j + 1)) * (u - i);
		return a + (b - a) * (v - j);
	};
}

/** The same ground, answered from what was asked before. */
export const known = (g: Ground, box: Box): Ground => ({
	level: g.level,
	toBank: remember(g.toBank, box),
	height: remember(g.height, box)
});
