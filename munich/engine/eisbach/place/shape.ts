// A shape as plain lists of numbers, before it is anybody's geometry: so it can be grown in another
// thread than the page's (engine/eisbach/grower.ts), and the page only hands it to the card.

/** Every list by the name its material reads it under: `each` numbers a corner; `unit` for bytes that
 * stand for shares of one. */
export type Shape = {
	lists: Record<
		string,
		{ array: Float32Array | Uint8Array | Int8Array; each: number; unit?: boolean }
	>;
	index: Uint32Array | Uint16Array;
	/** So many corners of the index are thick wood; the rest is twigs. */
	thick?: number;
};

/** The same shape with short numbers for its corners, if there are few enough of them. */
export function short(shape: Shape): Shape {
	const { array, each } = shape.lists.position!;
	const few = array.length / each <= 0xffff;
	return few ? { ...shape, index: Uint16Array.from(shape.index) } : shape;
}
