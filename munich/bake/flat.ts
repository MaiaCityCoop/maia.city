// The map's ground is cut into triangles without a thought for height. A triangle a hundred metres
// long and a hand wide lies flat only on a flat field: where the land bends it stands on its edge,
// a wall of stretched stones across the street. Such a one is laid over with its neighbour, so
// that both become triangles of an honest width.
import type { HeightAt } from '../city/height';
import type { Arrays } from '../city/pack';

/** Narrower than this, metres, and higher than that above its long side: it would show. */
const THIN = 0.6;
const HIGH = 0.035;
/** Numbers of the file for each piece (bake/ground). */
const WORDS = 9;

type Corner = (v: number) => readonly [x: number, z: number];
const cross = (a: readonly number[], b: readonly number[], c: readonly number[]): number =>
	(b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!);

/** The place in its triangle, 0 to 2, of the corner that lies on the long side; -1 if it is broad.
 * Asked of every triangle there is, so it makes nothing. */
function apex(index: Uint32Array, i: number, v0: number, xz: Uint16Array, metre: number): number {
	const [a, b, c] = [(v0 + index[i]!) * 2, (v0 + index[i + 1]!) * 2, (v0 + index[i + 2]!) * 2];
	const [ux, uz] = [xz[b]! - xz[a]!, xz[b + 1]! - xz[a + 1]!];
	const [wx, wz] = [xz[c]! - xz[a]!, xz[c + 1]! - xz[a + 1]!];
	const [ab, ac] = [ux * ux + uz * uz, wx * wx + wz * wz];
	const bc = (wx - ux) ** 2 + (wz - uz) ** 2;
	const far = Math.sqrt(Math.max(ab, ac, bc)) * metre;
	if (far < 2 || Math.abs(ux * wz - uz * wx) * metre * metre > THIN * far) return -1;
	return bc >= ab && bc >= ac ? 0 : ac >= ab ? 1 : 2;
}

/** Whether corner `r` lies off the straight line from `a` to `b` when all three lie on the land. */
function stands([r, a, b]: readonly (readonly [number, number])[], height: HeightAt): boolean {
	const [dx, dz] = [b![0] - a![0], b![1] - a![1]];
	const t = ((r![0] - a![0]) * dx + (r![1] - a![1]) * dz) / (dx * dx + dz * dz);
	const [low, high] = [height(...a!), height(...b!)];
	return Math.abs(height(...r!) - low - (high - low) * t) > HIGH;
}

/** The corners of all triangles, with every sliver that would stand up turned into its neighbour. */
export function laidFlat(arrays: Arrays, height: HeightAt): Uint32Array {
	const [pieces, xz] = [arrays.pieces as Int32Array, arrays.xz as Uint16Array];
	const index = (arrays.index as Uint32Array).slice();
	for (let p = 0; p < pieces.length; p += WORDS) {
		const [x0, z0, size, v0] = [2, 3, 4, 5].map((k) => pieces[p + k]!) as [
			number,
			number,
			number,
			number
		];
		const [first, last] = [pieces[p + 7]!, pieces[p + 7]! + pieces[p + 8]!];
		const at: Corner = (v) => [
			x0 + (xz[(v0 + v) * 2]! / 65535) * size,
			z0 + (xz[(v0 + v) * 2 + 1]! / 65535) * size
		];
		for (let round = 0, more = true; more && round < 6; round++) {
			more = false;
			for (let i = first; i < last; i += 3) {
				const k = apex(index, i, v0, xz, size / 65535);
				if (k < 0) continue;
				const three = [0, 1, 2].map((n) => at(index[i + ((k + n) % 3)]!));
				if (stands(three, height) && turned(index, i, k, [first, last], at)) more = true;
			}
		}
	}
	return index;
}

/** Turns the long side of triangle `i`, opposite its corner `k`, into the other way across. */
function turned(
	index: Uint32Array,
	i: number,
	k: number,
	[first, last]: readonly [number, number],
	at: Corner
): boolean {
	const [r, a, b] = [index[i + k]!, index[i + ((k + 1) % 3)]!, index[i + ((k + 2) % 3)]!];
	for (let j = first; j < last; j += 3) {
		if (j === i) continue;
		for (let n = 0; n < 3; n++) {
			if (index[j + ((n + 1) % 3)] !== b || index[j + ((n + 2) % 3)] !== a) continue;
			const s = index[j + n]!;
			// Both must keep facing the way the neighbour does, and neither may be thinner than before.
			const way = Math.sign(cross(at(s), at(b), at(a)));
			const [one, two] = [cross(at(r), at(a), at(s)) * way, cross(at(r), at(s), at(b)) * way];
			if (one <= 0.02 || two <= 0.02) return false;
			index.set([r, a, s], i);
			index.set([r, s, b], j);
			return true;
		}
	}
	return false;
}
