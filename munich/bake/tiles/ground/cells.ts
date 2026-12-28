// Which tile every cell of the ground belongs to. Cells are 32, 64 or 128 metres long, and those of
// the centre are there twice: fine ones with kerbs, and coarser ones without. A square of 64 metres
// goes to one quarter of a tile as a whole, whatever lies in it, so that the fine ground, the plain
// one and the city seen from afar take each other's place without a gap and without overlapping.
import { CORE, inBox, WORLD } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import { tileAt, type TileId } from '../../../city/tile';
import { QUARTER } from '../../../engine/stream/ground/data';

/** Numbers the bake writes for a piece, and for a cell of steps (bake/ground.ts). */
export const [WORDS, STEPS] = [9, 5];
export const SQUARE = 64;
export const WIDE = (WORLD.maxX - WORLD.minX) / SQUARE;
export const HIGH = (WORLD.maxZ - WORLD.minZ) / SQUARE;

const column = (x: number) => Math.floor((x - WORLD.minX) / SQUARE);
const row = (z: number) => Math.floor((z - WORLD.minZ) / SQUARE);

/** The quarter of every square of 64 metres, by row and column. */
export class Homes {
	readonly of: TileId[];

	constructor({ pieces }: Arrays) {
		const middle = (k: number, at: number) => at + (k + 0.5) * SQUARE;
		this.of = Array.from({ length: WIDE * HIGH }, (_, k) =>
			tileAt(middle(k % WIDE, WORLD.minX), middle(Math.floor(k / WIDE), WORLD.minZ), QUARTER)
		);
		for (let p = 0; p < pieces!.length; p += WORDS) {
			const [x0, z0, size] = [pieces![p + 2]!, pieces![p + 3]!, pieces![p + 4]!];
			if (size <= SQUARE) continue;
			const id = tileAt(x0 + size / 2, z0 + size / 2, QUARTER);
			for (let z = z0; z < z0 + size; z += SQUARE)
				for (let x = x0; x < x0 + size; x += SQUARE) this.of[row(z) * WIDE + column(x)] = id;
		}
	}

	at(x: number, z: number): TileId {
		const [c, r] = [column(x), row(z)];
		return c < 0 || r < 0 || c >= WIDE || r >= HIGH
			? tileAt(x, z, QUARTER)
			: this.of[r * WIDE + c]!;
	}
}

/** What lies in one quarter: places in the baked lists. Those from `own` on are there a second time:
 * the fine ground of a quarter on the centre's edge takes the place of all the plain one there. */
export type Lot = { pieces: number[]; steps: number[]; own?: { pieces: number; steps: number } };
export type Lots = Map<TileId, Lot>;

/** The fine ground of the centre, and the plain one of the whole city, by quarters. */
export function lotsOf({ pieces, stepCells }: Arrays, homes: Homes): { fine: Lots; plain: Lots } {
	const [fine, plain]: [Lots, Lots] = [new Map(), new Map()];
	const lot = (lots: Lots, x: number, z: number): Lot => {
		const id = homes.at(x, z);
		const known = lots.get(id) ?? { pieces: [], steps: [] };
		lots.set(id, known);
		return known;
	};
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const [zone, x0, z0, size] = [1, 2, 3, 4].map((k) => pieces![p + k]!) as Four;
		lot(zone === 1 ? fine : plain, x0 + size / 2, z0 + size / 2).pieces.push(p);
	}
	for (let c = 0; c < stepCells!.length; c += STEPS) {
		const [x0, z0, size] = [stepCells![c]!, stepCells![c + 1]!, stepCells![c + 2]!];
		const [x, z] = [x0 + size / 2, z0 + size / 2];
		lot(inBox(x, z, CORE) ? fine : plain, x, z).steps.push(c);
	}
	for (const [id, own] of fine) {
		const all = plain.get(id);
		if (!all) continue;
		own.own = { pieces: own.pieces.length, steps: own.steps.length };
		own.pieces.push(...all.pieces.filter((p) => !inCore(pieces!, p + 2)));
		own.steps.push(...all.steps);
	}
	return { fine, plain };
}
/** Whether a cell lies in the centre, by the place of its corner in a list. */
const inCore = (list: ArrayLike<number>, at: number): boolean => {
	const half = list[at + 2]! / 2;
	return inBox(list[at]! + half, list[at + 1]! + half, CORE);
};
type Four = [number, number, number, number];
