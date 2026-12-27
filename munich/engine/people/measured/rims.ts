// The open edges in the skin of a face: small helpers for lids and lips, which grow out of them.
import type { V3 } from '../models/shape';
import type { FaceMode, Skin } from './contract';
import type { PeopleFile } from './file';

export const pointOf = ({ points }: Skin, i: number): V3 => [
	points[i * 3]!,
	points[i * 3 + 1]!,
	points[i * 3 + 2]!
];

/**
 * The open edge of a net as pairs of points, in the order in which its triangles run. The line on
 * which both halves of a head meet is none, though each half has points of its own there.
 */
export function edges(skin: Skin, wanted: (i: number) => boolean): [number, number][] {
	const seen = new Map<number, [number, number]>();
	const { triangles, points } = skin;
	const many = points.length;
	const own = Uint8Array.from({ length: many / 3 }, (_, i) => +wanted(i));
	for (let t = 0; t < triangles.length; t += 3)
		for (let k = 0; k < 3; k++) {
			const i = triangles[t + k]!;
			if (!own[i]) continue;
			const j = triangles[t + (k < 2 ? k + 1 : 0)]!;
			if (!own[j] || (!points[i * 3] && !points[j * 3])) continue;
			if (!seen.delete(j * many + i)) seen.set(i * many + j, [i, j]);
		}
	return [...seen.values()];
}

/** A curve through places in any order: its height over x, level beyond both ends. */
export function curve(places: readonly (readonly [x: number, v: number])[]): (x: number) => number {
	const own = [...places].sort((a, b) => a[0] - b[0]);
	return (x) => {
		if (!own.length) return 0;
		if (x <= own[0]![0]) return own[0]![1];
		const k = own.findIndex(([at]) => at >= x);
		if (k < 0) return own.at(-1)![1];
		const [[x0, v0], [x1, v1]] = [own[k - 1]!, own[k]!];
		return x1 - x0 < 1e-7 ? v1 : v0 + ((v1 - v0) * (x - x0)) / (x1 - x0);
	};
}

/** Where a movement of the face takes every point of half a head at its full share. */
export function wayOf(file: PeopleFile, mode: FaceMode): (i: number) => V3 {
	const { points, modes, reach } = file.meta.skins.head;
	const m = modes.indexOf(mode);
	const ways = file.arrays['head-modes'] as Uint8Array;
	const [n, step] = [points.closest, reach[m]! / 127];
	const at = (c: number, i: number) => (ways[(m * 3 + c) * n + i]! - 128) * step;
	return (i) => [at(0, i), at(1, i), at(2, i)];
}
