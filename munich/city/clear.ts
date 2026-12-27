// Clears a piece of the city of the plants and street furniture the map put there, for a place
// that brings its own.
import type { Arrays } from './pack';

type Row = Int32Array | Uint16Array | Uint8Array;

/** The rows of a list, so many numbers each, that are to stay. */
function pick<T extends Row>(from: T, wide: number, kept: number[]): T {
	const out = new (from.constructor as new (n: number) => T)(kept.length * wide);
	kept.forEach((row, i) => out.set(from.subarray(row * wide, (row + 1) * wide), i * wide));
	return out;
}

/** What stands in the city without what stands where "gone" says. */
export function cleared(arrays: Arrays, gone: (x: number, z: number) => boolean): Arrays {
	const { at, trees, bushAt, bushes } = arrays as Record<string, Row>;
	const rows = (from: Row, wide: number, x: number) =>
		Array.from({ length: from.length / wide }, (_, i) => i).filter(
			(i) => !gone(from[i * wide + x]! / 100, from[i * wide + x + 1]! / 100)
		);
	const standing = rows(at!, 3, 1);
	const low = rows(bushAt!, 2, 0);
	// The trees come first in the list; lamps, bins and benches after them have no crown to keep.
	const grown = standing.filter((i) => i < trees!.length / 3);
	return {
		...arrays,
		...{ at: pick(at!, 3, standing), trees: pick(trees!, 3, grown) },
		...{ bushAt: pick(bushAt!, 2, low), bushes: pick(bushes!, 3, low) }
	} as Arrays;
}

/** The map without the beds, hedges and shrubberies that begin where "gone" says. A plot is its kind,
 * its height, how many rings it has and how many points each; the points lie in a list of their own. */
export function clearedBeds(arrays: Arrays, gone: (x: number, z: number) => boolean): Arrays {
	const { plots, plotAt } = arrays as { plots: Uint16Array; plotAt: Int32Array };
	const [rows, points]: [number[], number[]] = [[], []];
	for (let at = 0, point = 0; at < plots.length; ) {
		const next = at + 3 + plots[at + 2]!;
		const past = plots.subarray(at + 3, next).reduce((sum, size) => sum + size, point);
		if (!gone(plotAt[point * 2]! / 100, plotAt[point * 2 + 1]! / 100)) {
			rows.push(...plots.subarray(at, next));
			points.push(...plotAt.subarray(point * 2, past * 2));
		}
		[at, point] = [next, past];
	}
	return { ...arrays, plots: Uint16Array.from(rows), plotAt: Int32Array.from(points) } as Arrays;
}
