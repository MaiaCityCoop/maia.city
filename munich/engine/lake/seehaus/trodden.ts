// Where the garden's gravel lies, and how the lake's own ground makes room for it.
import type { Pt } from '../../../city/geo';
import { toBank } from '../place';
import { smooth } from '../shore/land';
import { inside } from './plan';

/** What feet have kept free of grass: the garden, the ways around the house, the bank. */
const TRODDEN: readonly Pt[] = [
	[1650, -2596],
	[1668.5, -2597],
	[1669.2, -2579],
	[1671, -2578.5],
	[1690, -2578.5],
	[1690, -2536],
	[1713, -2542],
	[1723, -2540],
	[1722, -2505],
	[1708, -2503],
	[1690, -2504.5],
	[1676, -2503.5],
	[1655, -2502],
	[1636, -2503],
	[1636, -2520],
	[1650, -2545]
];
/** Metres from the edge of the gravel, positive on it. */
export function toEdge(x: number, z: number): number {
	let least = 99;
	TRODDEN.forEach((a, i) => {
		const b = TRODDEN[(i + 1) % TRODDEN.length]!;
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz);
		const k = Math.min(Math.max(t, 0), 1);
		least = Math.min(least, Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k));
	});
	return inside(TRODDEN, x, z) ? least : -least;
}

/**
 * Sinks the lake's ground a little where gravel hides it. Its triangles are longer than the
 * gravel's, so on a bent slope their middles would look out of it as bare patches.
 */
export function settle(position: Float32Array): void {
	for (let i = 0; i < position.length; i += 3) {
		const [x, z] = [position[i]!, position[i + 2]!];
		if (x < 1636 || x > 1724 || z < -2598 || z > -2502) continue;
		const deep = smooth(0.5, 2.2, toEdge(x, z)) * smooth(0.4, 1.8, toBank(x, z));
		position[i + 1]! -= 0.1 * deep;
	}
}
