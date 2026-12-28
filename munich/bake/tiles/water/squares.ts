// The squares of water of every tile, as the engine has them when its own water stands: the banks
// raised to the land, stone laid, and one cell of the neighbours around each.
import { type TileId, tileAt } from '../../../city/tile';
import type { Arrays } from '../../../city/pack';
import { QUARTER } from '../../../engine/stream/ground/data';
import { DOTS, FINE, SIDE, STEPS } from '../../../engine/stream/water/data';
import { wound } from '../../../engine/stream/wire';
import { CELLS, type LayerName, TILE } from '../../../engine/water/file';
import { gnawedOf } from '../../../engine/water/patches';
import { runs, share, type Sheet } from '../../../engine/water/sheet';

/** Squares by the tile in which their middle lies. */
export function homesOf(sheet: Sheet): Map<TileId, number[]> {
	const out = new Map<TileId, number[]>();
	sheet.tiles.forEach((_, slot) => {
		const [x, z] = sheet.corner(slot);
		const id = tileAt(x + TILE / 2, z + TILE / 2, QUARTER);
		out.set(id, [...(out.get(id) ?? []), slot]);
	});
	return out;
}

const held = (v: number) => Math.min(Math.max(v, 0), TILE - 1);
/** Where in the whole city's lists the cells of a square and those around it lie. */
export function placesOf(sheet: Sheet, slot: number): Int32Array {
	const { wide } = sheet.meta;
	const t = sheet.tiles[slot]!;
	const [c0, r0] = [(t % wide) * TILE, Math.floor(t / wide) * TILE];
	return Int32Array.from({ length: DOTS }, (_, d) => {
		const [c, r] = [(d % SIDE) - 1, Math.floor(d / SIDE) - 1];
		const own = c >= 0 && r >= 0 && c < TILE && r < TILE;
		const at = own ? slot * CELLS + r * TILE + c : sheet.index(c0 + c, r0 + r);
		// Beyond the last square the cell at the edge goes on.
		return at < 0 ? slot * CELLS + held(r) * TILE + held(c) : at;
	});
}

export function squaresOf(
	sheet: Sheet,
	slots: readonly number[],
	gnawed = gnawedOf(sheet)
): Arrays {
	const { fields, bases, tiles } = sheet;
	const at = slots.flatMap((slot) => [...placesOf(sheet, slot)]);
	const base = Float32Array.from(slots, (slot) => bases[slot]!);
	const told = (name: LayerName, by: (v: number) => number) => at.map((i) => by(fields[name][i]!));
	const fine = FINE.map((name) => {
		const steps = at.map((i, d) => {
			const own = name === 'level' ? base[Math.floor(d / DOTS)]! : 0;
			const v = Math.round((fields[name][i]! - own) * STEPS[name]);
			if (Math.abs(v) > 32767) throw new Error(`${name} ${v / STEPS[name]} is out of reach`);
			return v;
		});
		return [name, wound(steps, SIDE)] as const;
	});
	const byte = (name: 'bank' | 'swing') =>
		Uint8Array.from(told(name, (v) => Math.min(Math.round(v * STEPS[name]), 255)));
	return {
		at: Uint16Array.from(slots, (slot) => tiles[slot]!),
		...{ base, gnawed: Uint8Array.from(slots, (slot) => gnawed[slot]!) },
		...Object.fromEntries(fine),
		flow: Uint8Array.from([
			...told('flowX', runs),
			...told('flowZ', runs),
			...told('rough', share),
			...told('stony', share)
		]),
		...{ bank: byte('bank'), swing: byte('swing') }
	};
}
