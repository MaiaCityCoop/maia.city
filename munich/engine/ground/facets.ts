// The ground outside the centre as it is drawn, not as the land lies: its triangles are long, and
// what is as thin as a rail has to follow them exactly or it sinks in and floats by turns.
import { type Box, CORE, inBox } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { bent, bends, type Corner } from './bend';

/** Numbers the bake writes for each piece of ground (bake/ground.ts). */
export const WORDS = 9;
/** Metres of one square of the list in which a triangle is looked up. */
const SQUARE = 16;
type Facet = readonly [Corner, Corner, Corner];

/** One piece of ground as it is drawn: its corners, and which three of them make each triangle.
 * Outside the centre long ones are divided where the land bends, as engine/ground/mesh.ts does. */
export function facetsOf(
	arrays: Arrays,
	p: number,
	height: HeightAt
): { corners: Corner[]; index: ArrayLike<number> } {
	const { pieces, xz, index, lift } = arrays as unknown as Record<string, Int32Array>;
	const [, zone, x0, z0, size, v0, count, i0, n] = pieces!.subarray(
		p,
		p + WORDS
	) as unknown as number[];
	const own = index!.subarray(i0!, i0! + n!);
	const corners = Array.from({ length: count! }, (_, v): Corner => {
		const at = (v0! + v) * 2;
		return {
			x: x0! + (xz![at]! / 65535) * size!,
			z: z0! + (xz![at + 1]! / 65535) * size!,
			lift: (lift![v0! + v]! - 128) / 100
		};
	});
	const outside = zone !== 1 && !inBox(x0! + size! / 2, z0! + size! / 2, CORE);
	if (!outside || !bends(x0!, z0!, size!, height)) return { corners, index: own };
	return { corners, index: bent(corners, [...own], height) };
}

/** Height of the drawn ground in the cells of the map that are `wanted`, all outside the centre;
 * elsewhere the land. Whoever calls wants few: every triangle in them is listed. */
export function drawn(arrays: Arrays, height: HeightAt, wanted: (cell: Box) => boolean): HeightAt {
	const pieces = arrays.pieces as Int32Array;
	const squares = new Map<string, Facet[]>();
	const list = (facet: Facet) => {
		const reach = (of: number[]) =>
			[Math.floor(Math.min(...of) / SQUARE), Math.floor(Math.max(...of) / SQUARE)] as const;
		const [x0, x1] = reach(facet.map((c) => c.x));
		const [z0, z1] = reach(facet.map((c) => c.z));
		for (let i = x0; i <= x1; i++)
			for (let j = z0; j <= z1; j++) {
				const key = `${i},${j}`;
				const known = squares.get(key);
				if (known) known.push(facet);
				else squares.set(key, [facet]);
			}
	};
	for (let p = 0; p < pieces.length; p += WORDS) {
		const [x0, z0, size] = [pieces[p + 2]!, pieces[p + 3]!, pieces[p + 4]!];
		if (pieces[p + 1] === 1 || inBox(x0 + size / 2, z0 + size / 2, CORE)) continue;
		if (!wanted({ minX: x0, minZ: z0, maxX: x0 + size, maxZ: z0 + size })) continue;
		const { corners, index } = facetsOf(arrays, p, height);
		for (let i = 0; i < index.length; i += 3)
			list([corners[index[i]!]!, corners[index[i + 1]!]!, corners[index[i + 2]!]!]);
	}
	return (x, z) => {
		for (const facet of squares.get(`${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`) ?? []) {
			const [a, b, c] = facet;
			const whole = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
			const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / whole;
			const v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / whole;
			if (!(u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001)) continue;
			const [p, q, r] = facet.map((k) => height(k.x, k.z) + k.lift) as [number, number, number];
			return p + (q - p) * u + (r - p) * v;
		}
		return height(x, z);
	};
}
