// Whatever stands by the stone and is made of something else: streets on bridges, falling water, a
// lawn. Its shapes keep the lists their own materials read, and every number of them is told in
// whole steps, so that a file of them is small and the page has nothing left to work out.
import type { Arrays } from '../../../city/pack';
import type { Sheet } from '../contract';
import { unwound } from '../wire';

/** Steps to a metre, or to a one: corners are right to a quarter of a millimetre. */
export const STEPS = 2000;
export type PlainMeta = {
	shapes: { rows: { name: string; size: number }[]; ball: Sheet['ball'] }[];
};
/** The name of a list in the file: the shape's number, and which of its lists it is. */
export const listOf = (shape: number, name = 'index'): string => `${shape}${name}`;

export const plainOf = ({ arrays, meta }: { arrays: Arrays; meta: PlainMeta }): Sheet[] =>
	meta.shapes.map(({ rows, ball }, i) => {
		const list = (name: string, size: number): Float32Array =>
			Float32Array.from(
				unwound(arrays[listOf(i, name)] as Uint8Array, Int32Array, size),
				(v) => v / STEPS
			);
		const lists = rows.map(({ name, size }) => ({ name, size, array: list(name, size) }));
		const corners = lists[0]!.array.length / lists[0]!.size;
		const index = arrays[listOf(i)] as Uint8Array;
		return {
			rows: lists,
			index: corners > 65536 ? unwound(index, Uint32Array) : unwound(index, Uint16Array),
			ball
		};
	});
