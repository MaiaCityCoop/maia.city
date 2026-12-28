// The lawns of the tiles that are here, for the one question the meadow asks (meadow/contract.ts):
// where grass grows, half a metre from point to point, and how far the drawn ground lies off the
// land there. Both come with their tile and go with it; where none is, nothing grows yet.
import type { Box } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { between, NONE, STEP } from '../../meadow/lying';
import { type Cover, key, type Patch, SIDE, TILE } from '../../meadow/wide';

/** Numbers per patch: column and row, both from -512, how many of its points are grass, and where
 * its bits lie, or NOWHERE if all points are the same. */
export const PATCH = 4;
export const NOWHERE = 65535;
const BITS = (SIDE * SIDE) / 8;
/** Points along one side of a block of the other grid (meadow/lying.ts). */
export const BLOCK = 32;
/** Metres over a tile's edge up to which an answer depends on what came with it: its patches and blocks
 * have their middle in the tile, and a point asks the ones around it as well. */
const OVER = Math.max(TILE, (BLOCK * STEP) / 2 + STEP);
/** All that has to be asked anew when a tile has come. */
export const around = ({ minX, minZ, maxX, maxZ }: Box): Box => ({
	minX: minX - OVER,
	minZ: minZ - OVER,
	maxX: maxX + OVER,
	maxZ: maxZ + OVER
});

export class Lawns {
	private readonly patches = new Map<number, Patch>();
	private readonly blocks = new Map<number, Int16Array>();

	readonly cover: Cover = (i, j) => this.patches.get(key(i, j));

	/** The patches of a tile come, or go. */
	patch(at: Uint16Array, bits: Uint8Array, there: boolean): void {
		for (let k = 0; k < at.length; k += PATCH) {
			const [i, j, many, slot] = [at[k]! - 512, at[k + 1]! - 512, at[k + 2]!, at[k + 3]!];
			if (!there) {
				this.patches.delete(key(i, j));
				continue;
			}
			const share = many / (SIDE * SIDE);
			const points = slot === NOWHERE ? share : bits.subarray(slot * BITS, (slot + 1) * BITS);
			this.patches.set(key(i, j), { points, share });
		}
	}

	/** The same for the blocks that say how far lawns lie off the land. */
	block(at: Uint16Array, gaps: Int16Array, there: boolean): void {
		const size = BLOCK * BLOCK;
		for (let k = 0; k < at.length; k += 2) {
			const name = at[k]! * 256 + at[k + 1]!;
			if (there) this.blocks.set(name, gaps.subarray((k / 2) * size, (k / 2 + 1) * size));
			else this.blocks.delete(name);
		}
	}

	private readonly point = (i: number, j: number): number =>
		this.blocks.get((i >> 5) * 256 + (j >> 5))?.[(j & 31) * BLOCK + (i & 31)] ?? NONE;

	/** The height of the ground as its triangles have it. */
	lying =
		(land: HeightAt): HeightAt =>
		(x, z) =>
			land(x, z) + between(this.point, x, z);

	get size(): number {
		return this.patches.size + this.blocks.size;
	}
}
