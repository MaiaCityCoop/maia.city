// The height of the city wherever somebody asks for it, near or far, whether a tile is there or not.
// Nearly all of it is small already: the map's own heights lie thirty-two metres apart, and the places
// that bend them do so in code (landOf in engine/opening.ts). Only the northern walk along the Isar
// read the whole map to shape its land. What came of that lies here, a millimetre exact.
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { Folded } from '../../folded';
import { onGrid } from '../../isar/north/land';

/** Units of the file in a metre. */
export const FINE = 1000;
/** The rows of points follow the river (engine/isar/north/grid.ts): where the first lies, how many
 * points each has, and how many rows in a band begin in the same column. */
export type LiftMeta = { north: number; line: number; band: number };

/** Steps from what the three points before say, low bytes first: a slope becomes nearly nothing. */
export function flattened(values: Int16Array, line: number): Uint8Array {
	const out = new Uint8Array(values.length * 2);
	for (let i = 0; i < values.length; i++) {
		const step = (values[i]! - told(values, i, line) + 0x20000) & 0xffff;
		const code = step < 0x8000 ? step * 2 : (0x10000 - step) * 2 - 1;
		[out[i], out[values.length + i]] = [code & 255, code >> 8];
	}
	return out;
}
export function risen(bytes: Uint8Array, line: number): Int16Array {
	const many = bytes.length / 2;
	const out = new Int16Array(many);
	for (let i = 0; i < many; i++) {
		const code = bytes[i]! | (bytes[many + i]! << 8);
		out[i] = told(out, i, line) + (code & 1 ? -(code + 1) / 2 : code / 2);
	}
	return out;
}
function told(values: Int16Array, i: number, line: number): number {
	const [first, top] = [i % line === 0, i < line];
	const west = first ? 0 : values[i - 1]!;
	const north = top ? 0 : values[i - line]!;
	return west + north - (first || top ? 0 : values[i - line - 1]!);
}

/** Metres the walk's land lies over the map's. */
export function liftOf({ arrays, meta }: { arrays: Arrays; meta: LiftMeta }): HeightAt {
	const { north, line, band } = meta;
	const starts = arrays.liftStarts as Int32Array;
	// Three of four points lie beside the walk, where there is nothing to add.
	const lift = new Folded(risen(arrays.lift as Uint8Array, line));
	const rows = lift.length / line;
	const at = (c: number, r: number): number => {
		const row = r - north;
		if (row < 0 || row >= rows) return 0;
		const column = c - starts[Math.floor(row / band)]!;
		return column < 0 || column >= line ? 0 : lift.at(row * line + column) / FINE;
	};
	return (x, z) => onGrid(at, x, z);
}
