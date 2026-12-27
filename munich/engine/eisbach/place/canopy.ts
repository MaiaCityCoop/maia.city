// How much sky is left under the crowns. Every spray of leaves is counted into a coarse grid; from
// any place one can then ask how much light finds its way down between them. This makes the wood
// deep: bright at the edge of the stream, dim under the trees, black behind the bushes.
import { ZERO } from '../plan';
import type { V3 } from './dice';

/** Metres: the box the grid spans, and the side of a cell. */
const BOX = { x0: 872, x1: 956, z0: -776, z1: -648, tall: 28 } as const;
const CELL = 1;
const [NX, NZ, NY] = [(BOX.x1 - BOX.x0) / CELL, (BOX.z1 - BOX.z0) / CELL, BOX.tall / CELL] as const;

/** Directions into the sky, weighed as a level surface feels them, some of them low. */
const RAYS: readonly (readonly [number, number, number, weight: number])[] = Array.from(
	{ length: 16 },
	(_, i) => {
		const y = 0.12 + (0.86 * (i + 0.5)) / 16;
		const r = Math.sqrt(1 - y * y);
		const turn = i * 2.39996;
		return [Math.cos(turn) * r, y, Math.sin(turn) * r, 0.25 + y] as const;
	}
);

export class Canopy {
	private readonly grid = new Float32Array(NX * NZ * NY);

	private index(x: number, y: number, z: number): number {
		const [i, j, k] = [
			Math.floor((x - BOX.x0) / CELL),
			Math.floor((y - ZERO) / CELL),
			Math.floor((z - BOX.z0) / CELL)
		];
		return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : (j * NZ + k) * NX + i;
	}

	/** Square metres of leaves at a place. */
	add([x, y, z]: V3, area: number): void {
		const i = this.index(x, y, z);
		if (i >= 0) this.grid[i]! += area / (CELL * CELL);
	}

	/** 1 under the open sky, near 0 deep in the wood; `lean` tilts the asking surface. */
	light(at: V3, lean: V3 = [0, 1, 0]): number {
		let sum = 0;
		let all = 0;
		for (const [dx, dy, dz, weight] of RAYS) {
			const facing = Math.max(0.35 + 0.65 * (dx * lean[0] + dy * lean[1] + dz * lean[2]), 0.05);
			let thick = 0;
			for (let far = 0.9; far < 22; far += far < 6 ? CELL : 2) {
				const i = this.index(at[0] + dx * far, at[1] + dy * far, at[2] + dz * far);
				if (i < 0) break;
				thick += this.grid[i]! * (far < 6 ? 1 : 2);
			}
			sum += Math.exp(-thick * 0.34) * weight * facing;
			all += weight * facing;
		}
		return all ? Math.min(sum / all, 1) : 1;
	}
}
