// Where a street runs over a shore at the height of the shore: at the ends of bridges the map's
// carriageway and the river's own bank lie in the same place, and grass on the bank would stand in
// the middle of the street.
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { WORDS } from '../../../engine/ground/facets';
import { type Kind, kindOf, LOWER } from '../../../engine/ground/kinds';
import { CELLS, TILE } from '../../../engine/water/file';
import type { Sheet } from '../../../engine/water/sheet';

const STREET: ReadonlySet<number> = new Set([
	...LOWER.keys(),
	...(['steelflush', 'grooveflush', 'symbol', 'cycle'] as const satisfies Kind[]).map(kindOf)
]);
/** Metres a bank may lie under the street and still be seen on it; deeper down the street is a bridge. */
const UNDER = 2;

export type Water = Pick<Sheet, 'index' | 'corner' | 'fields' | 'meta'>;
type Pt = readonly [number, number];
const side = (a: Pt, b: Pt, x: number, z: number) =>
	(b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);

/** Goes over the cells whose middle lies in a triangle. Corners count from the frame, in metres. */
function* within(a: Pt, b: Pt, c: Pt): Generator<Pt> {
	const [xs, zs] = [0, 1].map((k) => [a[k]!, b[k]!, c[k]!]) as [number[], number[]];
	for (let r = Math.ceil(Math.min(...zs) - 0.5); r + 0.5 <= Math.max(...zs); r++)
		for (let q = Math.ceil(Math.min(...xs) - 0.5); q + 0.5 <= Math.max(...xs); q++) {
			const [x, z] = [q + 0.5, r + 0.5];
			const all = [side(a, b, x, z), side(b, c, x, z), side(c, a, x, z)];
			if (all.every((v) => v >= 0) || all.every((v) => v <= 0)) yield [q, r];
		}
}

/** Marks the cells of the water whose middle a carriageway or a cycle track covers. */
export function streetsOf({ pieces, xz, index, kinds }: Arrays, water: Water): Uint8Array {
	const out = new Uint8Array(water.fields.level.length);
	const { minX, minZ } = water.meta;
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const [, zone, x0, z0, size, v0, , i0, n] = pieces!.subarray(p, p + WORDS) as never as number[];
		// The centre lies in the map twice: with its kerbs, and as plain as everything around it.
		if (zone === 1 || !STREET.has(kinds![p / WORDS]!)) continue;
		const corner = (i: number): Pt => {
			const v = (v0! + index![i]!) * 2;
			return [x0! + (xz![v]! / 65535) * size! - minX, z0! + (xz![v + 1]! / 65535) * size! - minZ];
		};
		for (let i = i0!; i < i0! + n!; i += 3)
			for (const [q, r] of within(corner(i), corner(i + 1), corner(i + 2))) {
				const at = water.index(q, r);
				if (at >= 0) out[at] = 1;
			}
	}
	return out;
}

/** The cells of a tile's squares, square after square, on which nothing may be strewn. */
export function trodden(
	street: Uint8Array,
	water: Water,
	slots: readonly number[],
	height: HeightAt
): Uint32Array {
	const { level, bed } = water.fields;
	return Uint32Array.from(
		slots.flatMap((slot, k) => {
			const [x, z] = water.corner(slot);
			const on = (c: number) => {
				const i = slot * CELLS + c;
				if (!street[i]) return false;
				const land = height(x + (c % TILE) + 0.5, z + Math.floor(c / TILE) + 0.5);
				return land - level[i]! - bed[i]! < UNDER;
			};
			return Array.from({ length: CELLS }, (_, c) => c)
				.filter(on)
				.map((c) => k * CELLS + c);
		})
	);
}
