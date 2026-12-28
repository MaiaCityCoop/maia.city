// The models of all birds on their way to the card. They are the longest work at the lake, so each is
// made by itself while somebody is still coming, and let go of as soon as its corners are packed.
import type { Piece } from '../../../people/library';
import type { Kind } from './kinds';
import { FINENESS, shaping } from './model';
import { BirdTable } from './table';

export type Stock = {
	table: BirdTable;
	/** By kind and fineness: where it lies in the table, and what it has to draw. */
	pieces: Piece[][];
	triangles: Record<string, number[]>;
};

/** Steps for every model: the parts of its body, and packing it. */
export const STEPS = 5;

export function* stocked(kinds: readonly Kind[]): Generator<void, Stock> {
	const [table, pieces]: [BirdTable, Piece[][]] = [new BirdTable(), []];
	const triangles: Stock['triangles'] = {};
	for (const kind of kinds) {
		const own: Piece[] = [];
		for (const fine of FINENESS) {
			const model = yield* shaping(kind, fine);
			yield;
			own.push({ ...table.add(model.data), triangles: model.triangles });
			yield;
		}
		pieces.push(own);
		triangles[kind.name] = own.map((it) => it.triangles);
	}
	return { table, pieces, triangles };
}
